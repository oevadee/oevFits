import { OCCASIONS, type Occasion } from '@oevfits/core/wardrobe/types';

import { createKvStore } from '@/db/kv';

/** Today's occasion. Null is All. It starts as All again each morning, and stays on this phone. */
type Saved = { date: string; occasion: Occasion };

const store = createKvStore<Saved | null>('today.occasion', {
  parse: (json) => {
    const saved = JSON.parse(json ?? 'null') as Partial<Saved> | null;
    return saved && typeof saved.date === 'string' && OCCASIONS.some((occasion) => occasion === saved.occasion)
      ? { date: saved.date, occasion: saved.occasion! }
      : null;
  },
  serialize: (saved) => JSON.stringify(saved),
  fallback: null,
  what: 'the occasion',
});

const on = (date: string, saved: Saved | null): Occasion | null => (saved?.date === date ? saved.occasion : null);

export function setOccasion(date: string, occasion: Occasion | null): void {
  store.set(occasion === null ? null : { date, occasion });
}

export const getOccasion = (date: string): Occasion | null => on(date, store.get());
export const useOccasion = (date: string): Occasion | null => on(date, store.useValue());

/** For tests. */
export const resetOccasion = store.reset;
