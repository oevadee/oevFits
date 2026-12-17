import { extractColors, render, unzip, zipDirectory } from '../api';

const mockNative = {
  render: jest.fn(async () => ({})),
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
