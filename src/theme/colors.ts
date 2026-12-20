import type { AccentTheme, Colors } from './types';

export type ColorScheme = 'dark' | 'light';

type Shades = Pick<
  Colors,
  'background' | 'surface' | 'text' | 'textMuted' | 'line' | 'accent' | 'onAccent' | 'accentText'
>;

// What every theme shares: garments sit on a neutral tile so their own colours read true.
// `cutoutHalo` must stay #RRGGBBAA; CutoutImage fades its alpha to zero.
const shared: Record<ColorScheme, Pick<Colors, 'danger' | 'garmentTile' | 'cutoutHalo'>> = {
  dark: { danger: '#FF8A80', garmentTile: '#4A4A4C', cutoutHalo: '#FFFFFF42' },
  light: { danger: '#B3261E', garmentTile: '#C0C0BD', cutoutHalo: '#0000001F' },
};

/**
 * One hue per theme, tuned per scheme: a brighter accent on dark, a deeper one on light.
 * Ultraviolet comes from the logo (#8F5BFF on #0B0B0C).
 */
export const accentThemes: Record<
  AccentTheme,
  { name: string } & Record<ColorScheme, Shades>
> = {
  ultraviolet: {
    name: 'Ultraviolet',
    dark: { background: '#0E0A1A', surface: '#1A1430', text: '#F4F1FF', textMuted: '#A79FC4', line: '#2C2448', accent: '#9B6DFF', onAccent: '#0B0B0C', accentText: '#A886FF' },
    light: { background: '#F7F4FF', surface: '#FFFFFF', text: '#1A1033', textMuted: '#5F5680', line: '#E2DAF7', accent: '#7C3AED', onAccent: '#FFFFFF', accentText: '#6D28D9' },
  },
  hotPink: {
    name: 'Hot Pink',
    dark: { background: '#160B0F', surface: '#24141A', text: '#FFF0F4', textMuted: '#C49AA6', line: '#3A2229', accent: '#FF5C9A', onAccent: '#160B0F', accentText: '#FF6FA8' },
    light: { background: '#FFF3F7', surface: '#FFFFFF', text: '#2A0E18', textMuted: '#7D5361', line: '#F6D7E2', accent: '#DB2777', onAccent: '#FFFFFF', accentText: '#BE185D' },
  },
  electricLime: {
    name: 'Electric Lime',
    dark: { background: '#0C100A', surface: '#171D13', text: '#F2F7EC', textMuted: '#9FAA94', line: '#283022', accent: '#C6FF3D', onAccent: '#0C100A', accentText: '#C6FF3D' },
    light: { background: '#F6FAEE', surface: '#FFFFFF', text: '#141A0A', textMuted: '#56614A', line: '#DCE7C8', accent: '#B5F23A', onAccent: '#141A0A', accentText: '#3F6B0E' },
  },
  cyberAqua: {
    name: 'Cyber Aqua',
    dark: { background: '#061418', surface: '#0E2229', text: '#E8FBFF', textMuted: '#8FB3BC', line: '#1A3640', accent: '#2EE6D6', onAccent: '#061418', accentText: '#2EE6D6' },
    light: { background: '#EFFAF9', surface: '#FFFFFF', text: '#06201E', textMuted: '#46635F', line: '#CBE7E3', accent: '#22D3C5', onAccent: '#06201E', accentText: '#0F766E' },
  },
  tangerine: {
    name: 'Tangerine',
    dark: { background: '#140D06', surface: '#22170D', text: '#FFF4E8', textMuted: '#C3A78A', line: '#3A2A1A', accent: '#FF8A1F', onAccent: '#140D06', accentText: '#FF9A3D' },
    light: { background: '#FFF6EE', surface: '#FFFFFF', text: '#24150A', textMuted: '#75594A', line: '#F3DCC8', accent: '#FF7A1A', onAccent: '#1F1206', accentText: '#C2410C' },
  },
  cobalt: {
    name: 'Cobalt',
    dark: { background: '#070B1A', surface: '#111832', text: '#EEF2FF', textMuted: '#98A2C8', line: '#222C52', accent: '#6B8FFF', onAccent: '#070B1A', accentText: '#7C9CFF' },
    light: { background: '#F3F6FF', surface: '#FFFFFF', text: '#0B1230', textMuted: '#4F5980', line: '#D6DEF5', accent: '#2F5BEA', onAccent: '#FFFFFF', accentText: '#2F5BEA' },
  },
  sunshine: {
    name: 'Sunshine',
    dark: { background: '#12100A', surface: '#1E1B12', text: '#FFF9E8', textMuted: '#B8AD8C', line: '#332E20', accent: '#FFD23F', onAccent: '#12100A', accentText: '#FFD23F' },
    light: { background: '#FFFBEB', surface: '#FFFFFF', text: '#1F1A06', textMuted: '#6B6245', line: '#F0E5BC', accent: '#FACC15', onAccent: '#1F1A06', accentText: '#946200' },
  },
};

export const accentThemeIds = Object.keys(accentThemes) as AccentTheme[];
export const DEFAULT_ACCENT_THEME: AccentTheme = 'ultraviolet';

/** Built once, so a theme's colours keep the same identity between renders. */
const built = Object.fromEntries(
  accentThemeIds.map((id) => [
    id,
    {
      dark: { ...shared.dark, ...accentThemes[id].dark },
      light: { ...shared.light, ...accentThemes[id].light },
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
    ...shared.light,
  },
};
