import type { RatingInput, Score, WarmthFelt } from '../types';

export const SCORES = [1, 2, 3, 4, 5] as const satisfies readonly Score[];

export type Scale = 'look' | 'feel' | 'comfort';
export const SCALES: { key: Scale; label: string; words: Record<Score, string> }[] = [
  { key: 'look', label: 'Look', words: { 1: 'Bad', 2: 'Not great', 3: 'Fine', 4: 'Good', 5: 'Great' } },
  { key: 'feel', label: 'Feel', words: { 1: 'Not me', 2: 'Unsure', 3: 'Fine', 4: 'Good', 5: 'Confident' } },
  {
    key: 'comfort', label: 'Comfort',
    words: { 1: 'Uncomfortable', 2: 'A bit off', 3: 'Fine', 4: 'Comfortable', 5: 'Forgot I wore it' },
  },
];

export const WARMTH: { value: WarmthFelt; label: string }[] = [
  { value: 'cold', label: 'Too cold' },
  { value: 'right', label: 'Just right' },
  { value: 'hot', label: 'Too hot' },
];

export const warmthLabel = (value: WarmthFelt): string =>
  WARMTH.find((option) => option.value === value)?.label ?? '';

/** 'Look 4 · Feel 5 · Comfort 4 · Just right' */
export const ratingParts = (rating: RatingInput): string[] => [
  ...SCALES.map(({ key, label }) => `${label} ${rating[key]}`),
  warmthLabel(rating.warmth),
];

/** For VoiceOver: 'Look 4 of 5, Feel 5 of 5, Comfort 4 of 5, Just right'. */
export const spokenRating = (rating: RatingInput): string =>
  [...SCALES.map(({ key, label }) => `${label} ${rating[key]} of 5`), warmthLabel(rating.warmth)].join(', ');
