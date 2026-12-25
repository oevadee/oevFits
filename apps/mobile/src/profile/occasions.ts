import type { Occasion } from '@oevfits/core/wardrobe/types';

import { createKvStore } from '@/db/kv';

import { markProfileChanged } from './changes';

export const OCCASION_LABELS: Record<Occasion, string> = {
  everyday: 'Everyday',
  work: 'Work',
  sport: 'Sport',
  'going-out': 'Going out',
  formal: 'Formal',
};

/**
 * Whether the account uses occasions. Off by default: then nothing about occasions shows anywhere,
 * and the tags on clothes change no outfit.
 */
const store = createKvStore('profile.occasions', {
  parse: (saved) => saved === '1',
  serialize: (on: boolean) => (on ? '1' : '0'),
  fallback: false,
  what: 'the occasions setting',
});

export function setOccasionsEnabled(on: boolean, { fromCloud = false } = {}): void {
  if (on === store.get()) return;
  store.set(on);
  if (!fromCloud) markProfileChanged();
}

export const getOccasionsEnabled = store.get;
export const useOccasionsEnabled = store.useValue;

/** For tests and after another account came to this phone. */
export const resetOccasionsEnabled = store.reset;
