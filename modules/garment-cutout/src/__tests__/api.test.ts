import { extractColors, relight, render, unzip, zipDirectory } from '../api';

const mockNative = {
  render: jest.fn(async () => ({})),
  relight: jest.fn(async () => ({})),
  extractColors: jest.fn(async () => []),
  zipDirectory: jest.fn(async () => ({})),
  unzip: jest.fn(async () => ({})),
};
jest.mock('../GarmentCutoutModule', () => ({
  __esModule: true,
  get default() {
    return mockNative;
  },
}));

test('render passes padding 0 on instead of the default', async () => {
  await render('session', { instanceIds: [1], padding: 0 });
  expect(mockNative.render).toHaveBeenCalledWith('session', expect.objectContaining({ padding: 0 }));
});

test('relight refuses a strength outside 0 to 1', async () => {
  await relight('file:///cutout.png', 0.5);
  expect(mockNative.relight).toHaveBeenCalledWith('file:///cutout.png', { strength: 0.5, thumbnailSize: 400 });
  await expect(relight('file:///cutout.png', NaN)).rejects.toThrow(RangeError);
  await expect(relight('file:///cutout.png', 2)).rejects.toThrow(RangeError);
});

test('extractColors asks for three colours and refuses counts that would crash Swift', async () => {
  await extractColors('file:///cutout.png');
  expect(mockNative.extractColors).toHaveBeenCalledWith('file:///cutout.png', 3);
  await expect(extractColors('file:///cutout.png', NaN)).rejects.toThrow(RangeError);
  await expect(extractColors('file:///cutout.png', 0)).rejects.toThrow(RangeError);
  expect(mockNative.extractColors).toHaveBeenCalledTimes(1);
});

test('zipDirectory passes its arguments on', async () => {
  await zipDirectory('file:///wardrobe/', 'backup.zip');
  expect(mockNative.zipDirectory).toHaveBeenCalledWith('file:///wardrobe/', 'backup.zip');
});

test('unzip passes its arguments on', async () => {
  await unzip('file:///backup.zip', 'restore');
  expect(mockNative.unzip).toHaveBeenCalledWith('file:///backup.zip', 'restore');
});
