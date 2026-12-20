import * as SystemUI from 'expo-system-ui';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Appearance, useColorScheme } from 'react-native';

import { syncAppIcon } from './appIcon';
import { paletteFor, type ColorScheme } from './colors';
import { readAccentTheme, readPreference, writeAccentTheme, writePreference } from './preference';
import type { AccentTheme, Colors, ThemePreference } from './types';

export type Theme = {
  colors: Colors;
  scheme: ColorScheme;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  /** The colour theme: background tint and accent, in both schemes. */
  accentTheme: AccentTheme;
  setAccentTheme: (theme: AccentTheme) => void;
};

const ThemeContext = createContext<Theme | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState(readPreference);
  const [accentTheme, setAccentThemeState] = useState(readAccentTheme);

  // While we force a scheme, this hook reports the forced one and not the iPhone's, so it only
  // counts in 'system' mode. After a reset to 'auto' it may be stale for a moment; the native
  // change event then corrects it.
  const reported = useColorScheme();
  const scheme: ColorScheme = preference === 'system' ? (reported ?? 'dark') : preference;
  const colors = paletteFor(accentTheme, scheme);

  // Keeps alerts, share sheets and keyboards in step. 'auto' removes the override.
  useLayoutEffect(() => {
    Appearance.setColorScheme(preference === 'system' ? 'auto' : preference);
  }, [preference]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.background).catch((error: unknown) => {
      console.warn('Could not set the root background', error);
    });
  }, [colors.background]);

  // The home screen icon follows the colour theme. Also fixes an icon left behind by an older build.
  useEffect(() => {
    void syncAppIcon(accentTheme);
  }, [accentTheme]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    writePreference(next);
  }, []);

  const setAccentTheme = useCallback((next: AccentTheme) => {
    setAccentThemeState(next);
    writeAccentTheme(next);
  }, []);

  const theme = useMemo(
    () => ({ colors, scheme, preference, setPreference, accentTheme, setAccentTheme }),
    [colors, scheme, preference, setPreference, accentTheme, setAccentTheme],
  );

  return <ThemeContext value={theme}>{children}</ThemeContext>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme must be used inside ThemeProvider');
  return theme;
}
