import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { ThemeProvider } from '@/theme';

import { CaptureScreen } from '../CaptureScreen';
import { analysis, rendered } from '../testFixtures';

const mockNative = {
  isCutoutSupported: jest.fn(() => true),
  analyze: jest.fn(),
  render: jest.fn(),
  instanceAt: jest.fn(),
  release: jest.fn(),
};
const mockAddLabItem = jest.fn();
const mockRouter = { canGoBack: () => true, back: jest.fn(), replace: jest.fn() };
const mockPicker = {
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
};
const mockPreventRemove = jest.fn();

jest.mock('garment-cutout', () => ({
  isCutoutSupported: () => mockNative.isCutoutSupported(),
  analyze: (...args: unknown[]) => mockNative.analyze(...args),
  render: (...args: unknown[]) => mockNative.render(...args),
  instanceAt: (...args: unknown[]) => mockNative.instanceAt(...args),
  release: (...args: unknown[]) => mockNative.release(...args),
}));
jest.mock('@/lab/storage', () => ({ addLabItem: (item: unknown) => mockAddLabItem(item) }));
jest.mock('@/lab/convert', () => ({
  toWebp: async (uri: string) => ({ format: 'png', uri, pngBytes: 1, webpBytes: null, webpKeptAlpha: null }),
}));
jest.mock('expo-image-picker', () => ({
  UIImagePickerPreferredAssetRepresentationMode: { Current: 'current' },
  requestCameraPermissionsAsync: () => mockPicker.requestCameraPermissionsAsync(),
  launchCameraAsync: (options: unknown) => mockPicker.launchCameraAsync(options),
  launchImageLibraryAsync: (options: unknown) => mockPicker.launchImageLibraryAsync(options),
}));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  usePreventRemove: (prevent: boolean) => {
    mockPreventRemove(prevent);
    return mockAllowLeaving;
  },
}));
const mockAllowLeaving = jest.fn();
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light' },
  impactAsync: async () => {},
}));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

const photo = { canceled: false, assets: [{ uri: 'file:///photo.heic' }] };

beforeEach(() => {
  jest.clearAllMocks();
  mockNative.isCutoutSupported.mockReturnValue(true);
  mockNative.analyze.mockResolvedValue(analysis([1]));
  mockNative.render.mockResolvedValue(rendered);
  mockPicker.launchImageLibraryAsync.mockResolvedValue(photo);
  mockAddLabItem.mockResolvedValue(undefined);
});

async function open() {
  const view = await render(<CaptureScreen />, { wrapper: ThemeProvider });
  return { view, user: userEvent.setup() };
}
const button = (name: string) => screen.getByRole('button', { name });

it('saves only after a verdict is chosen, then closes', async () => {
  const { user } = await open();
  await user.press(button('Choose from library'));
  expect(await screen.findByRole('button', { name: 'Save', disabled: true })).toBeTruthy();
  expect(mockPreventRemove).toHaveBeenLastCalledWith(true);

  await user.press(screen.getByRole('radio', { name: 'Keep' }));
  await user.press(button('Save'));
  await act(async () => {});

  expect(mockAddLabItem).toHaveBeenCalledTimes(1);
  expect(mockAllowLeaving).toHaveBeenCalled();
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('lists several objects as checkboxes', async () => {
  mockNative.analyze.mockResolvedValue(analysis([1, 2]));
  const { user } = await open();
  await user.press(button('Choose from library'));
  const second = await screen.findByRole('checkbox', { name: /Object 2/, checked: true });
  await user.press(second);
  expect(screen.getByRole('checkbox', { name: /Object 2/, checked: false })).toBeTruthy();
  await user.press(button('Continue'));
  expect(mockNative.render).toHaveBeenCalledWith('s1', { instanceIds: [1] });
});

it('asks before discarding and frees the session when the screen closes', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { view, user } = await open();
  await user.press(button('Choose from library'));
  await user.press(await screen.findByRole('button', { name: 'Discard' }));
  expect(alert).toHaveBeenCalledWith('Discard this cutout?', expect.anything(), expect.anything());
  expect(button('Save')).toBeTruthy();

  await view.unmount();
  expect(mockNative.release).toHaveBeenCalledWith('s1');
});

it('links to Settings when the camera is refused', async () => {
  mockPicker.requestCameraPermissionsAsync.mockResolvedValue({ granted: false });
  const { user } = await open();
  await user.press(button('Take photo'));
  expect(await screen.findByRole('button', { name: 'Open Settings' })).toBeTruthy();
  expect(mockPicker.launchCameraAsync).not.toHaveBeenCalled();
});

it('explains the stand-in and blocks the camera on the simulator', async () => {
  mockNative.isCutoutSupported.mockReturnValue(false);
  await open();
  expect(screen.getByRole('button', { name: 'Take photo', disabled: true })).toBeTruthy();
  expect(screen.getByText(/stand-in shape/)).toBeTruthy();
});
