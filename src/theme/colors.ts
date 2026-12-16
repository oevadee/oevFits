import type { Colors } from './types';

export type ColorScheme = 'dark' | 'light';

// Neutrals plus one quiet accent: the clothes are the only colourful thing on screen.
// `cutoutHalo` must stay #RRGGBBAA; CutoutImage fades its alpha to zero.
export const palettes: Record<ColorScheme, Colors> = {
  dark: {
    background: '#0B0B0C',
    surface: '#19191B',
    text: '#F3F3F4',
    textMuted: '#A0A0A6',
    line: '#2B2B2E',
    accent: '#B4C1D1',
    onAccent: '#0B0B0C',
    danger: '#FF8A80',
    garmentTile: '#4A4A4C',
    cutoutHalo: '#FFFFFF42',
  },
  light: {
    background: '#F8F8F6',
    surface: '#ECECE9',
    text: '#161617',
    textMuted: '#5E5E63',
    line: '#DCDCD8',
    accent: '#3F5268',
    onAccent: '#FFFFFF',
    danger: '#B3261E',
    garmentTile: '#C0C0BD',
    cutoutHalo: '#0000001F',
  },
};
