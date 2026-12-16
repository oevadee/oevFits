import type { AnalyzeResult, RenderResult } from 'garment-cutout';

import { createCaptureController, type CaptureDeps } from '../controller';
import { analysis, rendered } from '../testFixtures';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

function setup(overrides: Partial<CaptureDeps> = {}) {
  const release = jest.fn();
  const deps = {
    pick: jest.fn(async () => ({ uri: 'file:///photo.jpg' })),
    analyze: jest.fn(async () => analysis([1])),
    render: jest.fn(async () => rendered),
    instanceAt: jest.fn(async () => 2),
    release,
    toWebp: jest.fn(async () => ({
      format: 'webp' as const,
      uri: 'file:///cutout.webp',
      pngBytes: 2000,
      webpBytes: 700,
      webpKeptAlpha: true,
    })),
    addLabItem: jest.fn(async () => undefined),
    ...overrides,
  };
  return { deps, release, capture: createCaptureController(deps) };
}

it('goes from photo to saved item and frees the session once', async () => {
  const { deps, release, capture } = setup();
  await capture.pick('library');
  await settle();
  expect(capture.getState().step).toBe('review');

  capture.edit({ verdict: 'keep', note: '  good ' });
  capture.save(false);
  capture.save(false);
  expect(release).not.toHaveBeenCalled();
  await settle();

  expect(capture.getState().step).toBe('done');
  expect(deps.addLabItem).toHaveBeenCalledTimes(1);
  expect(deps.addLabItem).toHaveBeenCalledWith({
    scenario: 'plain',
    verdict: 'keep',
    note: 'good',
    format: 'webp',
    cutoutUri: 'file:///cutout.webp',
    thumbnailUri: 'file:///thumb.png',
    originalUri: 'file:///s1.jpg',
    width: 900,
    height: 1200,
    pngBytes: 2000,
    webpBytes: 700,
    webpKeptAlpha: true,
    instanceCount: 1,
    analyzeMs: 120,
    renderMs: 80,
  });
  expect(release.mock.calls).toEqual([['s1']]);
});

it('frees a session whose analysis finishes after a cancel', async () => {
  const pending = deferred<AnalyzeResult>();
  const { deps, release, capture } = setup({ analyze: jest.fn(() => pending.promise) });
  await capture.pick('camera');
  expect(capture.getState().step).toBe('analyzing');

  capture.reset();
  pending.resolve(analysis([1], 'late'));
  await settle();

  expect(capture.getState().step).toBe('choose');
  expect(release.mock.calls).toEqual([['late']]);
  expect(deps.render).not.toHaveBeenCalled();
});

it('waits for a running render before freeing its session', async () => {
  const pending = deferred<RenderResult>();
  const { deps, release, capture } = setup({ render: jest.fn(() => pending.promise) });
  await capture.pick('camera');
  await settle();
  capture.reset();
  await settle();
  expect(release).not.toHaveBeenCalled();

  pending.resolve(rendered);
  await settle();
  expect(release.mock.calls).toEqual([['s1']]);
  expect(capture.getState().step).toBe('choose');
});

it('finishes a save after the screen closes, then frees the session', async () => {
  const pending = deferred<undefined>();
  const { deps, release, capture } = setup({ addLabItem: jest.fn(() => pending.promise) });
  await capture.pick('camera');
  await settle();
  capture.edit({ verdict: 'reject' });
  capture.save(true);
  await settle();
  capture.reset();
  expect(release).not.toHaveBeenCalled();
  pending.resolve(undefined);
  await settle();
  expect(release).toHaveBeenCalledTimes(1);
});

it('keeps the cutout when saving fails', async () => {
  const { deps, release, capture } = setup({ addLabItem: jest.fn(async () => Promise.reject(new Error('full'))) });
  await capture.pick('camera');
  await settle();
  capture.edit({ verdict: 'keep' });
  capture.save(false);
  await settle();
  expect(capture.getState()).toMatchObject({ step: 'review', draft: { verdict: 'keep' } });
  expect(release).not.toHaveBeenCalled();
});

it('toggles the tapped object, unless the photo changed meanwhile', async () => {
  const pending = deferred<number | null>();
  const instanceAt = jest.fn(async (): Promise<number | null> => 2);
  const { deps, release, capture } = setup({ analyze: jest.fn(async () => analysis([1, 2])), instanceAt });
  await capture.pick('library');
  await settle();
  await capture.tap({ x: 0.5, y: 0.25 });
  expect(instanceAt).toHaveBeenCalledWith('s1', 0.5, 0.25);
  expect(capture.getState()).toMatchObject({ step: 'select', selected: [1] });

  instanceAt.mockReturnValueOnce(pending.promise);
  const tap = capture.tap({ x: 0.1, y: 0.1 });
  await capture.retake('library');
  await settle();
  expect(release).not.toHaveBeenCalled();
  pending.resolve(1);
  await tap;
  await settle();
  expect(release).toHaveBeenCalledTimes(1);
  expect(capture.getState()).toMatchObject({ step: 'select', selected: [1, 2] });
});

it('explains native errors in plain words and can retry', async () => {
  const analyze = jest
    .fn(async () => analysis([1]))
    .mockRejectedValueOnce(Object.assign(new Error('native'), { code: 'ERR_CUTOUT_LOAD' }));
  const { capture } = setup({ analyze });
  await capture.pick('library');
  await settle();
  expect(capture.getState()).toMatchObject({
    step: 'analyzeFailed',
    message: 'This photo could not be opened. Try another one.',
  });
  capture.retry();
  await settle();
  expect(capture.getState().step).toBe('review');
});

it('handles a cancelled, refused and broken picker', async () => {
  const pick = jest.fn<ReturnType<CaptureDeps['pick']>, []>(async () => null);
  const { capture } = setup({ pick });
  await capture.pick('camera');
  expect(capture.getState()).toMatchObject({ step: 'choose', picking: false, problem: null });
  pick.mockResolvedValueOnce({ problem: 'permission-denied' });
  await capture.pick('camera');
  expect(capture.getState()).toMatchObject({ problem: 'permission-denied' });
  pick.mockRejectedValueOnce(new Error('boom'));
  await capture.pick('camera');
  expect(capture.getState()).toMatchObject({ problem: 'picker-failed', picking: false });
});
