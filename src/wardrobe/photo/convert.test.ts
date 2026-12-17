import type { AlphaReport } from 'garment-cutout';

import { toWebp } from './convert';

const mockInspect = jest.fn<Promise<AlphaReport>, [string]>();
const mockSave = jest.fn();
const mockRelease = jest.fn();
const mockDelete = jest.fn();

jest.mock('garment-cutout', () => ({ inspectAlpha: (uri: string) => mockInspect(uri) }));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { WEBP: 'webp' },
  ImageManipulator: {
    manipulate: () => ({
      renderAsync: async () => ({ saveAsync: mockSave, release: mockRelease }),
      release: mockRelease,
    }),
  },
}));
jest.mock('expo-file-system', () => ({
  File: class {
    uri: string;
    constructor(path: string) {
      this.uri = path;
    }
    delete() {
      mockDelete(this.uri);
    }
  },
}));

const alpha = (bytes: number, transparentShare: number, hasTransparency = true): AlphaReport => ({
  width: 10, height: 10, bytes, hasTransparency, transparentShare,
});
const inspectReturns = (png: AlphaReport, webp: AlphaReport) =>
  mockInspect.mockImplementation(async (uri) => (uri === 'a.png' ? png : webp));
const fallback = { format: 'png', uri: 'a.png' };

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockSave.mockResolvedValue({ uri: 'a.webp' });
});

it('uses WebP when transparency survives, up to the exact limit', async () => {
  inspectReturns(alpha(500, 0.42), alpha(100, 0.4));
  expect(await toWebp('a.png')).toEqual({ format: 'webp', uri: 'a.webp' });
  expect(mockSave).toHaveBeenCalledWith({ format: 'webp', compress: 0.9 });
  expect(mockRelease).toHaveBeenCalledTimes(2);
  expect(mockDelete).not.toHaveBeenCalled();
});

it.each([
  ['WebP is opaque', alpha(500, 0.01), alpha(100, 0, false)],
  ['PNG is opaque', alpha(500, 0, false), alpha(100, 0.01)],
  ['the shares differ too much', alpha(500, 0.45), alpha(100, 0.4)],
])('keeps the PNG when %s', async (_name, png, webp) => {
  inspectReturns(png, webp);
  expect(await toWebp('a.png')).toEqual(fallback);
  expect(mockDelete).toHaveBeenCalledWith('a.webp');
});

it('falls back when saving fails', async () => {
  mockSave.mockRejectedValue(new Error('encoder'));
  expect(await toWebp('a.png')).toEqual(fallback);
  expect(mockRelease).toHaveBeenCalledTimes(2);
});

it('falls back when inspection fails', async () => {
  mockInspect.mockRejectedValue(new Error('inspect'));
  expect(await toWebp('a.png')).toEqual(fallback);
  expect(mockDelete).toHaveBeenCalledWith('a.webp');
});
