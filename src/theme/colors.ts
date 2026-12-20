import type { AccentTheme, Colors } from './types';

export type ColorScheme = 'dark' | 'light';

type Shades = Pick<
  Colors,
  'background' | 'surface' | 'text' | 'textMuted' | 'line' | 'accent' | 'onAccent' | 'accentText' | 'garmentTile'
>;

// What every theme shares. `cutoutHalo` must stay #RRGGBBAA; CutoutImage fades its alpha to zero.
const shared: Record<ColorScheme, Pick<Colors, 'danger' | 'cutoutHalo'>> = {
  dark: { danger: '#FF8A80', cutoutHalo: '#FFFFFF42' },
  light: { danger: '#B3261E', cutoutHalo: '#0000001F' },
};

/**
 * One hue per theme, tuned per scheme: a brighter accent on dark, a deeper one on light.
 * `garmentTile` is the theme's hue at middling brightness, behind every garment and outfit, so
 * black and white clothes both stand out on it.
 * Ultraviolet comes from the logo (#8F5BFF on #0B0B0C).
 */
export const accentThemes: Record<
  AccentTheme,
  { name: string } & Record<ColorScheme, Shades>
> = {
  ultraviolet: {
    name: 'Ultraviolet',
    dark: { background: '#0E0A1A', surface: '#1A1430', text: '#F4F1FF', textMuted: '#A79FC4', line: '#2C2448', accent: '#9B6DFF', onAccent: '#0B0B0C', accentText: '#A886FF', garmentTile: '#886CC3' },
    light: { background: '#F7F4FF', surface: '#FFFFFF', text: '#1A1033', textMuted: '#5F5680', line: '#E2DAF7', accent: '#7C3AED', onAccent: '#FFFFFF', accentText: '#6D28D9', garmentTile: '#AD96E0' },
  },
  hotPink: {
    name: 'Hot Pink',
    dark: { background: '#160B0F', surface: '#24141A', text: '#FFF0F4', textMuted: '#C49AA6', line: '#3A2229', accent: '#FF5C9A', onAccent: '#160B0F', accentText: '#FF6FA8', garmentTile: '#BD5C81' },
    light: { background: '#FFF3F7', surface: '#FFFFFF', text: '#2A0E18', textMuted: '#7D5361', line: '#F6D7E2', accent: '#DB2777', onAccent: '#FFFFFF', accentText: '#BE185D', garmentTile: '#DD89A9' },
  },
  electricLime: {
    name: 'Electric Lime',
    dark: { background: '#0C100A', surface: '#171D13', text: '#F2F7EC', textMuted: '#9FAA94', line: '#283022', accent: '#C6FF3D', onAccent: '#0C100A', accentText: '#C6FF3D', garmentTile: '#6D8436' },
    light: { background: '#F6FAEE', surface: '#FFFFFF', text: '#141A0A', textMuted: '#56614A', line: '#DCE7C8', accent: '#B5F23A', onAccent: '#141A0A', accentText: '#3F6B0E', garmentTile: '#8AAE33' },
  },
  cyberAqua: {
    name: 'Cyber Aqua',
    dark: { background: '#061418', surface: '#0E2229', text: '#E8FBFF', textMuted: '#8FB3BC', line: '#1A3640', accent: '#2EE6D6', onAccent: '#061418', accentText: '#2EE6D6', garmentTile: '#378881' },
    light: { background: '#EFFAF9', surface: '#FFFFFF', text: '#06201E', textMuted: '#46635F', line: '#CBE7E3', accent: '#22D3C5', onAccent: '#06201E', accentText: '#0F766E', garmentTile: '#34B3A8' },
  },
  tangerine: {
    name: 'Tangerine',
    dark: { background: '#140D06', surface: '#22170D', text: '#FFF4E8', textMuted: '#C3A78A', line: '#3A2A1A', accent: '#FF8A1F', onAccent: '#140D06', accentText: '#FF9A3D', garmentTile: '#A37143' },
    light: { background: '#FFF6EE', surface: '#FFFFFF', text: '#24150A', textMuted: '#75594A', line: '#F3DCC8', accent: '#FF7A1A', onAccent: '#1F1206', accentText: '#C2410C', garmentTile: '#D1955F' },
  },
  cobalt: {
    name: 'Cobalt',
    dark: { background: '#070B1A', surface: '#111832', text: '#EEF2FF', textMuted: '#98A2C8', line: '#222C52', accent: '#6B8FFF', onAccent: '#070B1A', accentText: '#7C9CFF', garmentTile: '#6279BF' },
    light: { background: '#F3F6FF', surface: '#FFFFFF', text: '#0B1230', textMuted: '#4F5980', line: '#D6DEF5', accent: '#2F5BEA', onAccent: '#FFFFFF', accentText: '#2F5BEA', garmentTile: '#8CA0DE' },
  },
  sunshine: {
    name: 'Sunshine',
    dark: { background: '#12100A', surface: '#1E1B12', text: '#FFF9E8', textMuted: '#B8AD8C', line: '#332E20', accent: '#FFD23F', onAccent: '#12100A', accentText: '#FFD23F', garmentTile: '#8E7A3A' },
    light: { background: '#FFFBEB', surface: '#FFFFFF', text: '#1F1A06', textMuted: '#6B6245', line: '#F0E5BC', accent: '#FACC15', onAccent: '#1F1A06', accentText: '#946200', garmentTile: '#BF9F37' },
  },
};

export const accentThemeIds = Object.keys(accentThemes) as AccentTheme[];
export const DEFAULT_ACCENT_THEME: AccentTheme = 'ultraviolet';

/** `accentSoft` and `glass`, made from a theme's own colours. */
function derived(scheme: ColorScheme, shades: Pick<Colors, 'accent' | 'surface'>): Pick<Colors, 'accentSoft' | 'glass'> {
  return {
    accentSoft: `${shades.accent}${scheme === 'light' ? '24' : '2E'}`,
    glass: `${shades.surface}${scheme === 'light' ? 'E6' : 'D9'}`,
  };
}

/** Built once, so a theme's colours keep the same identity between renders. */
const built = Object.fromEntries(
  accentThemeIds.map((id) => [
    id,
    {
      dark: { ...shared.dark, ...accentThemes[id].dark, ...derived('dark', accentThemes[id].dark) },
      light: { ...shared.light, ...accentThemes[id].light, ...derived('light', accentThemes[id].light) },
    },
  ]),
) as Record<AccentTheme, Record<ColorScheme, Colors>>;

export function paletteFor(theme: AccentTheme, scheme: ColorScheme): Colors {
  return built[theme][scheme];
}

/**
 * Neutral, theme-free colours for screens drawn over a live camera or photo, where a tinted
 * accent would fight the picture.
 */
export const palettes: Record<ColorScheme, Colors> = {
  dark: {
    background: '#0B0B0C',
    surface: '#19191B',
    text: '#F3F3F4',
    textMuted: '#A0A0A6',
    line: '#2B2B2E',
    accent: '#B4C1D1',
    onAccent: '#0B0B0C',
    accentText: '#B4C1D1',
    garmentTile: '#4A4A4C',
    accentSoft: '#B4C1D12E',
    glass: '#19191BD9',
    ...shared.dark,
  },
  light: {
    background: '#F8F8F6',
    surface: '#ECECE9',
    text: '#161617',
    textMuted: '#5E5E63',
    line: '#DCDCD8',
    accent: '#3F5268',
    onAccent: '#FFFFFF',
    accentText: '#3F5268',
    garmentTile: '#C0C0BD',
    accentSoft: '#3F526824',
    glass: '#ECECE9E6',
    ...shared.light,
  },
};
