import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { AppState, Linking, type AppStateStatus } from 'react-native';

import { fitPreview, GuidedCamera } from '../GuidedCamera';

type Permission = { granted: boolean; canAskAgain: boolean };

const mockTake = jest.fn();
const mockAsk = jest.fn(async () => ({}));
const mockStore = new Map<string, string>();
const mockMotion = { available: true, listeners: new Set<(motion: unknown) => void>() };
let mockPermission: Permission | null;
let mockFocused: boolean;
let mockSupported: boolean;
let mockCameraProps: { onCameraReady(): void; onMountError(): void; enableTorch: boolean } | null;

jest.mock('expo-camera', () => {
  const { useEffect, useImperativeHandle } = jest.requireActual('react');
  const refresh = async () => ({});
  return {
    useCameraPermissions: () => [mockPermission, mockAsk, refresh],
    CameraView: ({ ref, ...props }: { ref: unknown }) => {
      useImperativeHandle(ref, () => ({ takePictureAsync: mockTake }));
      // Not while rendering: a replaced view unmounts after its successor has rendered.
      useEffect(() => {
        mockCameraProps = props as unknown as typeof mockCameraProps;
        return () => {
          mockCameraProps = null;
        };
      });
      return null;
    },
  };
});
jest.mock('expo-sensors', () => ({
  DeviceMotion: {
    isAvailableAsync: async () => mockMotion.available,
    setUpdateInterval: () => {},
    addListener: (listener: (motion: unknown) => void) => {
      mockMotion.listeners.add(listener);
      return { remove: () => mockMotion.listeners.delete(listener) };
    },
  },
}));
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('garment-cutout', () => ({ isCutoutSupported: () => mockSupported }));
jest.mock('expo-haptics', () => ({ ImpactFeedbackStyle: { Medium: 'medium' }, impactAsync: async () => {} }));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockStore.get(key) ?? null,
    setItemSync: (key: string, value: string) => mockStore.set(key, value),
  },
}));

const props = { category: 'shoes' as const, onPhoto: jest.fn(), onClose: jest.fn(), onPickLibrary: jest.fn() };
const shutter = () => screen.getByRole('button', { name: 'Take photo' });

async function open({ ready = true } = {}) {
  const view = await render(<GuidedCamera {...props} />);
  const stage = view.root!.queryAll((node) => typeof node.props.onLayout === 'function')[0];
  if (stage) await fireEvent(stage, 'layout', { nativeEvent: { layout: { width: 390, height: 560 } } });
  if (ready) await act(async () => mockCameraProps?.onCameraReady());
  return view;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.clear();
  mockMotion.available = true;
  mockMotion.listeners.clear();
  mockPermission = { granted: true, canAskAgain: true };
  mockFocused = true;
  mockSupported = true;
  mockCameraProps = null;
  mockTake.mockResolvedValue({ uri: 'file:///photo.jpg' });
});

test('hands over the photo', async () => {
  await open();
  await userEvent.press(shutter());
  expect(props.onPhoto).toHaveBeenCalledWith({ uri: 'file:///photo.jpg' });
});

test('takes one photo for a double tap', async () => {
  let finish = (_: { uri: string }) => {};
  mockTake.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  await open();
  const press = shutter().props.onClick;
  await act(async () => {
    press({});
    press({});
  });
  expect(mockTake).toHaveBeenCalledTimes(1);
  await act(async () => finish({ uri: 'file:///photo.jpg' }));
  expect(props.onPhoto).toHaveBeenCalledTimes(1);
});

test('waits for the camera', async () => {
  await open({ ready: false });
  expect(shutter()).toBeDisabled();
  await act(async () => mockCameraProps?.onCameraReady());
  expect(shutter()).toBeEnabled();
});

test('drops a photo that arrives after closing', async () => {
  let finish = (_: { uri: string }) => {};
  mockTake.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  const view = await open();
  await userEvent.press(shutter());
  await view.unmount();
  await act(async () => finish({ uri: 'file:///photo.jpg' }));
  expect(props.onPhoto).not.toHaveBeenCalled();
});

test('does not leave for the library while a photo is on its way', async () => {
  let finish = (_: { uri: string }) => {};
  mockTake.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  await open();
  await userEvent.press(shutter());
  const library = screen.getByRole('button', { name: 'Library' });
  expect(library).toBeDisabled();
  await userEvent.press(library);
  expect(props.onPickLibrary).not.toHaveBeenCalled();
  await act(async () => finish({ uri: 'file:///photo.jpg' }));
  expect(props.onPhoto).toHaveBeenCalledTimes(1);
  expect(library).toBeEnabled();
});

test('can shoot again after the app went to the background mid-capture', async () => {
  const listeners: ((state: AppStateStatus) => void)[] = [];
  jest.mocked(AppState.addEventListener).mockImplementationOnce((_, listener) => {
    listeners.push(listener);
    return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
  });
  let finishLate = (_: { uri: string }) => {};
  mockTake.mockReturnValueOnce(new Promise((resolve) => (finishLate = resolve)));
  await open();
  await userEvent.press(shutter());
  await act(async () => listeners.forEach((listener) => listener('background')));
  expect(mockCameraProps).toBeNull();
  await act(async () => listeners.forEach((listener) => listener('active')));
  await act(async () => mockCameraProps?.onCameraReady());
  expect(screen.getByText('That photo did not work. Try again.')).toBeTruthy();

  await act(async () => finishLate({ uri: 'file:///late.jpg' }));
  expect(props.onPhoto).not.toHaveBeenCalled();
  await userEvent.press(shutter());
  expect(props.onPhoto).toHaveBeenCalledWith({ uri: 'file:///photo.jpg' });
});

test('gives up on a photo that never arrives and starts the camera again', async () => {
  await open();
  jest.useFakeTimers();
  try {
    mockTake.mockReturnValueOnce(new Promise(() => {}));
    await act(async () => shutter().props.onClick({}));
    await act(async () => jest.advanceTimersByTime(7900));
    expect(screen.queryByText('That photo did not work. Try again.')).toBeNull();
    await act(async () => jest.advanceTimersByTime(200));
  } finally {
    jest.useRealTimers();
  }
  expect(screen.getByText('That photo did not work. Try again.')).toBeTruthy();
  expect(shutter()).toBeDisabled();
  await act(async () => mockCameraProps?.onCameraReady());
  await userEvent.press(shutter());
  expect(props.onPhoto).toHaveBeenCalledTimes(1);
});

test('says so when a photo fails, and can try again', async () => {
  jest.spyOn(console, 'warn').mockImplementationOnce(() => {});
  mockTake.mockRejectedValueOnce(new Error('no'));
  await open();
  await userEvent.press(shutter());
  expect(screen.getByText('That photo did not work. Try again.')).toBeTruthy();
  await userEvent.press(shutter());
  expect(props.onPhoto).toHaveBeenCalledTimes(1);
});

test('stops the camera, torch and motion when the screen loses focus', async () => {
  const view = await open();
  await userEvent.press(screen.getByRole('switch', { name: 'Torch' }));
  expect(mockCameraProps?.enableTorch).toBe(true);
  expect(mockMotion.listeners.size).toBe(1);

  mockFocused = false;
  await view.rerender(<GuidedCamera {...props} />);
  expect(mockCameraProps).toBeNull();
  expect(mockMotion.listeners.size).toBe(0);

  mockFocused = true;
  await view.rerender(<GuidedCamera {...props} />);
  expect(mockCameraProps?.enableTorch).toBe(false);
  expect(shutter()).toBeDisabled();
});

test('remembers the guide switch, which starts on', async () => {
  const view = await open();
  const guide = () => screen.getByRole('switch', { name: 'Guide' });
  expect(guide()).toBeChecked();
  await userEvent.press(guide());
  expect(guide()).not.toBeChecked();
  await view.unmount();
  await open();
  expect(guide()).not.toBeChecked();
});

test('shows the level, and works without a motion sensor', async () => {
  const view = await open();
  const gravity = { acceleration: null, accelerationIncludingGravity: { x: 0, y: 0, z: -9.8 } };
  await act(async () => mockMotion.listeners.forEach((listener) => listener(gravity)));
  expect(screen.getByLabelText('Phone is level')).toBeTruthy();
  await view.unmount();

  mockMotion.available = false;
  await open();
  expect(screen.queryByLabelText(/^Phone is/)).toBeNull();
  expect(shutter()).toBeEnabled();
});

test('asks for the camera, then points to Settings', async () => {
  mockPermission = { granted: false, canAskAgain: true };
  const view = await open();
  await userEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(mockAsk).toHaveBeenCalled();

  mockPermission = { granted: false, canAskAgain: false };
  const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  await view.rerender(<GuidedCamera {...props} />);
  await userEvent.press(screen.getByRole('button', { name: 'Open Settings' }));
  expect(openSettings).toHaveBeenCalled();
});

test('offers the library on a simulator', async () => {
  mockSupported = false;
  await open();
  expect(mockCameraProps).toBeNull();
  expect(shutter()).toBeDisabled();
  await userEvent.press(screen.getByRole('button', { name: 'Library' }));
  expect(props.onPickLibrary).toHaveBeenCalled();
});

test('recovers when the camera does not start', async () => {
  await open({ ready: false });
  await act(async () => mockCameraProps?.onMountError());
  await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(mockCameraProps).not.toBeNull();
});

test('the preview is always 3:4', () => {
  expect(fitPreview(390, 800)).toEqual({ width: 390, height: 520 });
  expect(fitPreview(390, 400)).toEqual({ width: 300, height: 400 });
  expect(fitPreview(0, 0)).toEqual({ width: 0, height: 0 });
});
