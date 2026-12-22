import type { Category } from '../types';

/** How much of the studio light a cutout gets. 'original' is the photo as it was taken. */
export const LOOKS = ['original', 'soft', 'studio'] as const;
export type Look = (typeof LOOKS)[number];

export const LOOK_OPTIONS: readonly { value: Look; label: string }[] = [
  { value: 'original', label: 'Original' },
  { value: 'soft', label: 'Soft light' },
  { value: 'studio', label: 'Studio light' },
];

export const LOOK_STRENGTH: Record<Exclude<Look, 'original'>, number> = { soft: 0.35, studio: 1 };

/**
 * Even light flattens what is meant to be uneven: the fade of jeans and the shape of shoes, hats and
 * bags. Those start with soft light, and everything else with studio light.
 */
const SOFT: readonly Category[] = [
  'pants', 'shorts', 'skirt', 'shoes', 'heels', 'flats', 'boots', 'hat', 'beanie', 'handbag',
];

export const lookFor = (category: Category): Look => (SOFT.includes(category) ? 'soft' : 'studio');
