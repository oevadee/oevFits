import {
  ThemeProvider as BaseThemeProvider,
  useTheme as useBaseTheme,
  type Theme as BaseTheme,
} from 'oev-design-system/native';
import { useEffect, useMemo, type ReactNode } from 'react';

import { syncAppIcon } from './appIcon';
import { paletteFor } from './colors';
import { themeStorage } from './preference';
import type { Colors } from './types';

export type Theme = Omit<BaseTheme, 'colors'> & { colors: Colors };

/** The design system's provider, with this app's storage and home screen icons. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <BaseThemeProvider storage={themeStorage}>
      <AppIcon />
      {children}
    </BaseThemeProvider>
  );
}

/** The home screen icon follows the colour theme. Also fixes an icon left behind by an older build. */
function AppIcon() {
  const { accentTheme } = useBaseTheme();
  useEffect(() => {
    void syncAppIcon(accentTheme);
  }, [accentTheme]);
  return null;
}

/** The design system's theme, with the colours for clothes added. */
export function useTheme(): Theme {
  const theme = useBaseTheme();
  return useMemo(() => ({ ...theme, colors: paletteFor(theme.accentTheme, theme.scheme) }), [theme]);
}
