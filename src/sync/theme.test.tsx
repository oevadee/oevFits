import { act, renderHook } from '@testing-library/react-native';

import { ThemeProvider, useTheme } from '@/theme';

import { themeSync, useThemeSync } from './theme';
import { OWNER, resetSync, setSync, sync } from './ui/testing';

const mockStore = new Map<string, string>();

jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockStore.get(key) ?? null,
    setItemSync: (key: string, value: string) => void mockStore.set(key, value),
  },
}));

it('takes the theme of the account after signing in, and passes on a new choice', async () => {
  resetSync();
  const account: Record<string, unknown> = { accentTheme: 'cobalt', preference: null };
  sync.callCloud.mockImplementation((async (name: string, args: Record<string, unknown>) => {
    if (name === 'save_settings' && args.p_accent_theme) account.accentTheme = args.p_accent_theme;
    return { ...account };
  }) as never);
  const { result } = await renderHook(() => (useThemeSync(), useTheme()), {
    wrapper: ({ children }) => <ThemeProvider storage={themeSync}>{children}</ThemeProvider>,
  });
  expect(result.current.accentTheme).toBe('ultraviolet');
  expect(sync.callCloud).not.toHaveBeenCalled();

  await act(async () => setSync({ email: OWNER.email }));
  expect(result.current.accentTheme).toBe('cobalt');

  await act(async () => result.current.setAccentTheme('hotPink'));
  expect(account.accentTheme).toBe('hotPink');

  // Signed out, a choice stays on this phone until somebody signs in.
  await act(async () => setSync({ email: null }));
  await act(async () => result.current.setAccentTheme('tangerine'));
  expect(account.accentTheme).toBe('hotPink');
  await act(async () => setSync({ email: OWNER.email }));
  expect(account.accentTheme).toBe('tangerine');
});
