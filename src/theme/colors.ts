import {
  accentThemeIds,
  paletteFor as basePaletteFor,
  palettes as basePalettes,
  type AccentTheme,
  type ColorScheme,
} from 'oev-design-system/tokens';

import type { Colors } from './types';

export { accentThemeIds, accentThemes, DEFAULT_ACCENT_THEME, type ColorScheme } from 'oev-design-system/tokens';

/**
 * The colours come from the design system. This file only adds what clothes need. Also used by the
 * web app, so nothing here may import React Native.
 *
 * The theme's hue at middling brightness, behind every garment and outfit, so black and white
 * clothes both stand out on it.
 */
const garmentTiles: Record<AccentTheme, Record<ColorScheme, string>> = {
  ultraviolet: { dark: '#886CC3', light: '#AD96E0' },
  hotPink: { dark: '#BD5C81', light: '#DD89A9' },
  electricLime: { dark: '#6D8436', light: '#8AAE33' },
  cyberAqua: { dark: '#378881', light: '#34B3A8' },
  tangerine: { dark: '#A37143', light: '#D1955F' },
  cobalt: { dark: '#6279BF', light: '#8CA0DE' },
  sunshine: { dark: '#8E7A3A', light: '#BF9F37' },
};

// Must stay #RRGGBBAA; CutoutImage fades its alpha to zero.
const cutoutHalo: Record<ColorScheme, string> = { dark: '#FFFFFF42', light: '#0000001F' };

function withClothes(theme: AccentTheme, scheme: ColorScheme): Colors {
  return {
    ...basePaletteFor(theme, scheme),
    garmentTile: garmentTiles[theme][scheme],
    cutoutHalo: cutoutHalo[scheme],
  };
}

/** Built once, so a theme's colours keep the same identity between renders. */
const built = Object.fromEntries(
  accentThemeIds.map((id) => [id, { dark: withClothes(id, 'dark'), light: withClothes(id, 'light') }]),
) as Record<AccentTheme, Record<ColorScheme, Colors>>;

export function paletteFor(theme: AccentTheme, scheme: ColorScheme): Colors {
  return built[theme][scheme];
}

/** Neutral, theme-free colours for screens drawn over a live camera or photo. */
export const palettes: Record<ColorScheme, Colors> = {
  dark: { ...basePalettes.dark, garmentTile: '#4A4A4C', cutoutHalo: cutoutHalo.dark },
  light: { ...basePalettes.light, garmentTile: '#C0C0BD', cutoutHalo: cutoutHalo.light },
};
