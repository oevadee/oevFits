import { paletteFor } from '@oevfits/core/theme/colors';
import { act, renderHook } from '@testing-library/react-native';
import * as icons from 'expo-alternate-app-icons';
import { Appearance, AppState } from 'react-native';

import { ThemeProvider, useTheme } from './ThemeProvider';

const mockStore = new Map<string, string>();

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockStore.get(key) ?? null,
    setItemSync: (key: string, value: string) => void mockStore.set(key, value),
  },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: jest.fn(async () => {}) }));

const setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
const mount = () => renderHook(() => useTheme(), { wrapper: ThemeProvider });

beforeEach(() => {
  mockStore.clear();
  setColorScheme.mockClear();
});

test('starts dark, even when the iPhone is light', async () => {
  const { result } = await mount();
  expect(result.current.preference).toBe('dark');
  expect(result.current.colors).toBe(paletteFor('ultraviolet', 'dark'));
  expect(setColorScheme).toHaveBeenLastCalledWith('dark');
});

test('remembers the choice after a restart', async () => {
  const first = await mount();
  await act(async () => first.result.current.setPreference('light'));
  expect(first.result.current.colors).toBe(paletteFor('ultraviolet', 'light'));
  await first.unmount();

  const second = await mount();
  expect(second.result.current.preference).toBe('light');
  expect(second.result.current.scheme).toBe('light');
});

test('matching the iPhone removes the override', async () => {
  const { result } = await mount();
  await act(async () => result.current.setPreference('system'));
  expect(setColorScheme).toHaveBeenLastCalledWith('auto');
  expect(result.current.scheme).toBe('light'); // what React Native's Jest setup reports
});

test('falls back to dark when the stored value is unknown', async () => {
  mockStore.set('theme.preference', 'sepia');
  const { result } = await mount();
  expect(result.current.preference).toBe('dark');
});

test('starts on Ultraviolet, the logo colour', async () => {
  const { result } = await mount();
  expect(result.current.accentTheme).toBe('ultraviolet');
});

test('remembers the colour theme after a restart, in both schemes', async () => {
  const first = await mount();
  await act(async () => first.result.current.setAccentTheme('hotPink'));
  expect(first.result.current.colors).toBe(paletteFor('hotPink', 'dark'));
  await act(async () => first.result.current.setPreference('light'));
  expect(first.result.current.colors).toBe(paletteFor('hotPink', 'light'));
  await first.unmount();

  const second = await mount();
  expect(second.result.current.accentTheme).toBe('hotPink');
  expect(second.result.current.colors).toBe(paletteFor('hotPink', 'light'));
});

test('falls back to Ultraviolet when the stored theme is unknown', async () => {
  mockStore.set('theme.accent', 'toString');
  const { result } = await mount();
  expect(result.current.accentTheme).toBe('ultraviolet');
});

test('the home screen icon follows the colour theme', async () => {
  // iOS changes it only while the app is open.
  AppState.currentState = 'active';
  await icons.setAlternateAppIcon(null);
  jest.mocked(icons.setAlternateAppIcon).mockClear();

  const { result } = await mount();
  expect(icons.setAlternateAppIcon).not.toHaveBeenCalled();

  await act(async () => result.current.setAccentTheme('hotPink'));
  expect(icons.getAppIconName()).toBe('HotPink');

  await act(async () => result.current.setAccentTheme('ultraviolet'));
  expect(icons.getAppIconName()).toBeNull();
});
