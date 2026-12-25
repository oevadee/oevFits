import { createKvStore } from '@/db/kv';

// Only yesterday is ever asked about, so the last skipped day is all there is to remember.
const store = createKvStore<string | null>('ratings.skipped', {
  parse: (saved) => saved,
  serialize: (date) => date,
  fallback: null,
  what: 'the skipped day',
});

/** Stops asking about this day. It can still be rated from History. */
export function skipRating(date: string): void {
  store.set(date);
}

export const useSkippedDate = store.useValue;
