import { paletteFor } from '@oevfits/core/theme/colors';
import type { Colors } from '@oevfits/core/theme/types';
import { AppIcon } from 'oev-design-system/app-icon';
import {
  ThemeProvider as BaseThemeProvider,
  useTheme as useBaseTheme,
  type Theme as BaseTheme,
  type ThemeProviderProps,
} from 'oev-design-system/native';
import { useMemo } from 'react';

import { themeStorage } from './preference';

export type Theme = Omit<BaseTheme, 'colors'> & { colors: Colors };

/**
 * The design system's provider, with this app's home screen icons. The app itself passes the storage that also knows
 * the theme of the account (src/sync/theme.ts); without one it stays on this phone.
 */
export function ThemeProvider({ children, storage = themeStorage }: ThemeProviderProps) {
  return (
    <BaseThemeProvider storage={storage}>
      <AppIcon />
      {children}
    </BaseThemeProvider>
  );
}

/** The design system's theme, with the colours for clothes added. */
export function useTheme(): Theme {
  const theme = useBaseTheme();
  return useMemo(() => ({ ...theme, colors: paletteFor(theme.accentTheme, theme.scheme) }), [theme]);
}
