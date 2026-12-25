import { CATEGORY_INFO } from '../../wardrobe/categories';
import type { Garment } from '../../wardrobe/types';

import { isNeutral, toOklch } from '../engine';

/** Everyday name of a colour, or null when `hex` is not one. */
export function colourName(hex: string): string | null {
  const colour = toOklch(hex);
  if (!colour) return null;
  const { l, c, h } = colour;
  if (isNeutral(colour)) return l < 0.36 ? 'black' : l > 0.9 ? 'white' : 'grey';
  if (h >= 335) return 'pink';
  if (h < 40) return l > 0.7 ? 'pink' : 'red';
  if (h < 110) {
    if (c < 0.09 && l > 0.72) return 'beige';
    if (l < 0.6) return h < 95 ? 'brown' : 'olive';
    return h < 75 ? 'orange' : 'yellow';
  }
  if (h < 175) return l < 0.6 && h < 130 ? 'olive' : 'green';
  if (h < 215) return 'teal';
  if (h < 290) return l < 0.4 ? 'navy' : 'blue';
  return 'purple';
}

/** 'the grey hoodie', or 'the Old favourite' when it has a name. */
export function phrase({ name, category, colors, pattern }: Garment): string {
  const own = name.trim();
  if (own) return `the ${own}`;
  const { label } = CATEGORY_INFO[category];
  const noun = label === 'T-shirt' ? label : label.toLowerCase();
  const colour = pattern === 'multicolor' || !colors[0] ? null : colourName(colors[0].hex);
  return colour ? `the ${colour} ${noun}` : `the ${noun}`;
}

/** For VoiceOver: 'Grey hoodie'. */
export function spokenName(garment: Garment): string {
  const words = phrase(garment).slice('the '.length);
  return words.charAt(0).toUpperCase() + words.slice(1);
}
