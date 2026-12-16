import { act, renderHook } from '@testing-library/react-native';
import { Appearance } from 'react-native';

import { palettes } from './colors';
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
  expect(result.current.colors).toBe(palettes.dark);
  expect(setColorScheme).toHaveBeenLastCalledWith('dark');
});

test('remembers the choice after a restart', async () => {
  const first = await mount();
  await act(async () => first.result.current.setPreference('light'));
  expect(first.result.current.colors).toBe(palettes.light);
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
