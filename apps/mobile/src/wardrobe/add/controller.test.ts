import { defaultDetails } from '@oevfits/core/wardrobe/categories';
import type { GarmentColor, NewGarment } from '@oevfits/core/wardrobe/types';
import type { AnalyzeResult, RenderResult } from 'garment-cutout';

import { analysis, relit, rendered } from '../photo/testFixtures';
import { createFlow, FlowError, type FlowDeps } from './controller';

const color = { hex: '#101010', share: 1 };
const settle = () => new Promise((resolve) => setImmediate(resolve));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function setup(overrides: Partial<FlowDeps> = {}) {
  const release = jest.fn();
  const save = jest.fn(async (_: NewGarment): Promise<unknown> => undefined);
  const deps = {
    pickFromLibrary: jest.fn(async () => ({ uri: 'file:///library.jpg' })),
    analyze: jest.fn(async () => analysis([1])),
    chooseObjects: jest.fn(({ instances }: AnalyzeResult) => ({ selected: instances.map(({ id }) => id), certain: true })),
    render: jest.fn(async () => rendered),
    relight: jest.fn(async () => relit),
    instanceAt: jest.fn(async () => 1),
    release,
    toWebp: jest.fn(async () => ({
      format: 'webp' as const, uri: 'file:///cutout.webp',
    })),
    extractColors: jest.fn(async (): Promise<GarmentColor[]> => [color]),
    save,
    ...overrides,
  };
  return { deps, release, save, flow: createFlow(deps, 'hoodie') };
}

it('stores defaults, detected colours and edits, and frees the session once', async () => {
  const { deps, flow, release, save } = setup();
  flow.photoTaken('file:///photo.jpg');
  await settle();
  expect(deps.render).toHaveBeenCalledWith('s1', { instanceIds: [1], padding: 0 });

  flow.edit({ warmth: 5 });
  flow.save(false);
  flow.save(false);
  await settle();

  expect(save.mock.calls).toEqual([[{
    ...defaultDetails('hoodie'), warmth: 5, colors: [color],
    photo: {
      cutoutUri: 'file:///cutout.webp', thumbnailUri: 'file:///lit-thumb.png', originalUri: 'file:///s1.jpg',
      format: 'webp', width: 900, height: 1200,
    },
  }]]);
  expect(flow.getState().step).toBe('done');
  expect(release.mock.calls).toEqual([['s1']]);
});

it('starts with even light, and makes each look only once', async () => {
  const relight = jest.fn(async () => relit);
  const { flow, save } = setup({ relight, toWebp: async (uri) => ({ format: 'png', uri }) });
  flow.photoTaken('p');
  await settle();
  expect(relight.mock.calls).toEqual([['file:///cutout.png', 1]]);
  for (const look of ['original', 'studio', 'soft', 'original'] as const) {
    flow.chooseLook(look);
    await settle();
    expect(flow.getState()).toMatchObject({ step: 'review', pending: null, cutout: { look } });
  }
  expect(relight.mock.calls).toEqual([['file:///cutout.png', 1], ['file:///cutout.png', 0.35]]);
  flow.save(false);
  await settle();
  expect(save.mock.calls[0]?.[0].photo).toMatchObject({ cutoutUri: 'file:///cutout.png', thumbnailUri: 'file:///thumb.png' });
});

it('falls back to the photo as it was taken when the light cannot be evened out', async () => {
  jest.spyOn(console, 'warn').mockImplementationOnce(() => {});
  const { flow } = setup({ relight: jest.fn(async () => Promise.reject(new Error('no'))) });
  flow.photoTaken('p');
  await settle();
  expect(flow.getState()).toMatchObject({ step: 'review', cutout: { look: 'original' } });
});

it('saves without colours when their detection fails', async () => {
  jest.spyOn(console, 'warn').mockImplementationOnce(() => {});
  const { flow, save } = setup({ extractColors: jest.fn(async () => Promise.reject(new Error('no'))) });
  flow.photoTaken('p');
  await settle();
  flow.save(true);
  await settle();
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ colors: [] }));
  expect(flow.getState()).toMatchObject({ step: 'camera', notice: 'saved' });
});

it('does not wait forever for colours', async () => {
  jest.useFakeTimers();
  try {
    const { flow } = setup({ extractColors: () => new Promise(() => {}) });
    flow.photoTaken('p');
    await jest.advanceTimersByTimeAsync(3000);
    expect(flow.getState()).toMatchObject({ step: 'review', cutout: { colors: [] } });
  } finally {
    jest.useRealTimers();
  }
});

it('frees a session that arrives after a cancel', async () => {
  const pending = deferred<AnalyzeResult>();
  const { deps, flow, release } = setup({ analyze: () => pending.promise });
  flow.photoTaken('p');
  flow.retake();
  pending.resolve(analysis([1], 'late'));
  await settle();
  expect(flow.getState().step).toBe('camera');
  expect(release.mock.calls).toEqual([['late']]);
  expect(deps.render).not.toHaveBeenCalled();
});

it('lets a running render finish before freeing its session, and ignores its result', async () => {
  const pending = deferred<RenderResult>();
  const { deps, flow, release } = setup({ render: () => pending.promise });
  flow.photoTaken('p');
  await settle();
  flow.reset();
  await settle();
  expect(release).not.toHaveBeenCalled();
  pending.resolve(rendered);
  await settle();
  expect(release.mock.calls).toEqual([['s1']]);
  expect(deps.toWebp).not.toHaveBeenCalled();
  expect(flow.getState().step).toBe('category');
});

it('can save again after a failure, and shows messages meant for the user', async () => {
  const save = jest.fn(async (): Promise<unknown> => undefined);
  save.mockRejectedValueOnce(new Error('SQLITE_FULL')).mockRejectedValueOnce(new FlowError('Gone.'));
  const { flow } = setup({ save });
  flow.photoTaken('p');
  await settle();
  flow.save(false);
  await settle();
  expect(flow.getState()).toMatchObject({ step: 'review', saveError: expect.stringContaining('try again') });
  flow.save(false);
  await settle();
  expect(flow.getState()).toMatchObject({ saveError: 'Gone.' });
  flow.save(false);
  await settle();
  expect(flow.getState().step).toBe('done');
});

it('returns to the camera when the library is cancelled or fails', async () => {
  const pickFromLibrary = jest.fn(async (): Promise<null> => null);
  const { flow } = setup({ pickFromLibrary });
  await flow.pickFromLibrary();
  expect(flow.getState()).toMatchObject({ step: 'camera', picking: false, notice: null });
  pickFromLibrary.mockRejectedValueOnce(new Error('x'));
  await flow.pickFromLibrary();
  expect(flow.getState()).toMatchObject({ step: 'camera', picking: false, notice: 'picker-failed' });
});

it('holds both sessions during a retake and frees each one once', async () => {
  const analyze = jest.fn(async () => analysis([1]));
  const { flow, release } = setup({ analyze });
  flow.photoTaken('p');
  await settle();

  analyze.mockResolvedValueOnce(analysis([], 's2'));
  flow.retake();
  flow.photoTaken('q');
  await settle();
  expect(flow.getState().step).toBe('empty');
  expect(release).not.toHaveBeenCalled();
  flow.keepPrevious();
  expect(flow.getState().step).toBe('review');
  expect(release.mock.calls).toEqual([['s2']]);

  analyze.mockResolvedValueOnce(analysis([1], 's3'));
  flow.retake();
  flow.photoTaken('r');
  await settle();
  expect(flow.getState().step).toBe('review');
  expect(release.mock.calls).toEqual([['s2'], ['s1']]);
});
