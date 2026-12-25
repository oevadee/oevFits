import { defaultDetails } from '@oevfits/core/wardrobe/categories';
import type { Garment } from '@oevfits/core/wardrobe/types';
import { act, render, screen, userEvent } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';

import { analysis, relit, rendered } from '../photo/testFixtures';
import { EditScreen } from './EditScreen';

const navy = { hex: '#1B2440', share: 0.8 };
const red = { hex: '#C81E1E', share: 1 };
const garment: Garment = {
  ...defaultDetails('tshirt'), id: 'g1', createdAt: 1, updatedAt: 1, name: 'Blue tee', colors: [navy],
  photo: { cutoutPath: 'c.webp', thumbnailPath: 't.png', originalPath: 'o.jpg', width: 900, height: 1000 },
};

let mockLive: { garment: Garment | null; loading: boolean; error: string | null; retry?: () => void };
const mockUpdate = jest.fn();
const mockReplace = jest.fn();
const mockRouter = { canGoBack: () => true, back: jest.fn(), replace: jest.fn() };
const mockPreventRemove = jest.fn();
const mockColors = jest.fn();
const mockAnalysis = analysis([1]);
const mockAnalyze = jest.fn(async (_: string) => mockAnalysis);
const mockRelit = relit;
const mockRendered = rendered;

jest.mock('../storage', () => ({
  useGarment: () => mockLive,
  useCategoryCounts: jest.requireActual('@oevfits/core/wardrobe/storage/rows').emptyCounts,
  updateGarment: (...args: unknown[]) => mockUpdate(...args),
  replacePhoto: (...args: unknown[]) => mockReplace(...args),
  resolveUri: (path: string) => `file:///documents/${path}`,
}));
jest.mock('garment-cutout', () => ({
  analyze: (uri: string) => mockAnalyze(uri),
  render: async () => mockRendered,
  relight: async () => mockRelit,
  release: async () => {},
  extractColors: () => mockColors(),
}));
jest.mock('@/camera', () => ({
  GuidedCamera: jest.requireActual('../add/testMocks').MockCamera,
  GuideOutline: () => null,
}));
jest.mock('../photo/convert', () => ({ toWebp: async (uri: string) => ({ format: 'png', uri }) }));
jest.mock('../photo/pickPhoto', () => ({ pickPhoto: async () => null }));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: 'g1' }),
  usePreventRemove: (prevent: boolean) => {
    mockPreventRemove(prevent);
    return () => {};
  },
}));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

beforeEach(() => {
  jest.clearAllMocks();
  mockLive = { garment, loading: false, error: null };
  mockUpdate.mockResolvedValue(true);
  mockReplace.mockResolvedValue(true);
  mockColors.mockResolvedValue([red]);
});

const button = (name: string) => screen.getByRole('button', { name });

async function open() {
  await render(<EditScreen />, { wrapper: ThemeProvider });
  return userEvent.setup();
}

it('saves only changed fields, then closes', async () => {
  const user = await open();
  expect(screen.getByRole('button', { name: 'Save', disabled: true })).toBeTruthy();
  expect(mockPreventRemove).toHaveBeenLastCalledWith(false);

  await user.press(button('Warmth, Warm'));
  await user.press(button('Pattern, Graphic'));
  await user.press(button('Pattern, Solid'));
  expect(mockPreventRemove).toHaveBeenLastCalledWith(true);
  await user.press(button('Save'));
  expect(mockUpdate.mock.calls).toEqual([['g1', { warmth: 4 }]]);
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('keeps the changes when saving fails', async () => {
  mockUpdate.mockRejectedValueOnce(new Error('full'));
  const user = await open();
  await user.press(button('Warmth, Warm'));
  await user.press(button('Save'));
  expect(screen.getByText('Your changes were not saved. Try again.')).toBeTruthy();
  expect(mockRouter.back).not.toHaveBeenCalled();
  await user.press(button('Save'));
  expect(mockUpdate).toHaveBeenCalledTimes(2);
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('replaces the photo, keeps earlier changes and offers the new colours', async () => {
  const user = await open();
  await user.press(button('Warmth, Warm'));
  await user.press(button('Replace photo'));
  expect(screen.getByText('camera for tshirt')).toBeTruthy();
  await user.press(button('Shutter'));
  await user.press(await screen.findByRole('button', { name: 'Use this photo' }));
  await act(async () => {});
  expect(mockReplace).toHaveBeenCalledWith('g1', expect.objectContaining({ width: 900, height: 1200 }));
  expect(screen.getByText('Red')).toBeTruthy();
  await user.press(button('Save'));
  expect(mockUpdate).toHaveBeenCalledWith('g1', { warmth: 4, colors: [red] });
});

it('improves the light of the stored photo without the camera', async () => {
  const user = await open();
  await user.press(button('Improve light'));
  await user.press(await screen.findByRole('button', { name: 'Use this photo' }));
  await act(async () => {});
  expect(mockAnalyze).toHaveBeenCalledWith('file:///documents/o.jpg');
  expect(mockReplace).toHaveBeenCalledWith('g1', expect.objectContaining({ thumbnailUri: 'file:///lit-thumb.png' }));
});

it('says so when the garment disappeared during a photo replacement', async () => {
  mockReplace.mockResolvedValue(false);
  const user = await open();
  await user.press(button('Replace photo'));
  await user.press(button('Shutter'));
  await user.press(await screen.findByRole('button', { name: 'Use this photo' }));
  expect(await screen.findByText('This garment no longer exists.')).toBeTruthy();
});

it('handles a missing garment', async () => {
  mockLive = { garment: null, loading: false, error: null };
  const user = await open();
  expect(screen.getByText('This garment is gone')).toBeTruthy();
  await user.press(button('Go back'));
  expect(mockRouter.back).toHaveBeenCalled();
});

it('can be tried again when the garment could not be loaded', async () => {
  const retry = jest.fn();
  mockLive = { garment: null, loading: false, error: 'disk', retry };
  const user = await open();
  expect(screen.getByText('This garment could not be loaded')).toBeTruthy();
  await user.press(button('Try again'));
  expect(retry).toHaveBeenCalled();
  expect(mockRouter.back).not.toHaveBeenCalled();
});
