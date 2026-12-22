import type { Colors as BaseColors } from 'oev-design-system/tokens';

export type { AccentTheme, ThemePreference } from 'oev-design-system/tokens';

/** The design system's colours, and the two that only clothes need. */
export type Colors = BaseColors & {
  /** Behind every garment in the wardrobe. Black and white clothes must both stand out on it. */
  garmentTile: string;
  /** Soft light behind cutouts: a glow on dark, a shadow on light. */
  cutoutHalo: string;
};
