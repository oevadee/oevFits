import type { Level, Pattern, Season } from '../types';

export const LEVELS = [1, 2, 3, 4, 5] as const satisfies readonly Level[];

export const WARMTH_LABELS: Record<Level, string> = {
  1: 'Very light', 2: 'Light', 3: 'Medium', 4: 'Warm', 5: 'Very warm',
};

export const FORMALITY_LABELS: Record<Level, string> = {
  1: 'Very casual', 2: 'Casual', 3: 'Smart casual', 4: 'Smart', 5: 'Formal',
};

export const SEASON_LABELS: Record<Season, string> = {
  spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter',
};

export const PATTERN_LABELS: Record<Pattern, string> = {
  solid: 'Solid', striped: 'Striped', checked: 'Checked', print: 'Print', other: 'Other',
};

const HUES: [until: number, name: string][] = [
  [15, 'red'], [45, 'orange'], [70, 'yellow'], [165, 'green'], [195, 'turquoise'],
  [255, 'blue'], [290, 'purple'], [345, 'pink'], [361, 'red'],
];

/** A plain word for a colour, because a swatch alone says nothing to VoiceOver. */
export function colorName(hex: string): string {
  const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) return 'Colour';
  const [r, g, b] = match.slice(1).map((part) => parseInt(part, 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const spread = max - Math.min(r, g, b);
  const lightness = max - spread / 2;

  // Near black and white, a colour cast is camera noise rather than something people would name.
  if (max < 0.16) return 'Black';
  if (spread < 0.08) {
    if (lightness > 0.9) return 'White';
    return lightness < 0.35 ? 'Dark grey' : lightness > 0.7 ? 'Light grey' : 'Grey';
  }

  const sector = max === r ? ((g - b) / spread + 6) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  const hue = sector * 60;
  if (hue >= 15 && hue < 70 && spread < 0.35 && lightness > 0.6) return 'Beige';
  if (hue >= 10 && hue < 45 && lightness < 0.45) return lightness < 0.2 ? 'Dark brown' : 'Brown';
  if (hue >= 195 && hue < 255 && lightness < 0.25) return 'Navy';

  const name = HUES.find(([until]) => hue < until)?.[1] ?? 'red';
  const shade = lightness < 0.3 ? 'Dark ' : lightness > 0.75 ? 'Light ' : '';
  return shade ? shade + name : name.charAt(0).toUpperCase() + name.slice(1);
}
