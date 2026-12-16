export type ThemePreference = 'dark' | 'light' | 'system';

export type Colors = {
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  line: string;
  accent: string;
  onAccent: string;
  danger: string;
  /** Behind every garment in the wardrobe. Black and white clothes must both stand out on it. */
  garmentTile: string;
  /** Soft light behind cutouts: a glow on dark, a shadow on light. */
  cutoutHalo: string;
};
