import { createKvStore } from '@/db/kv';
import { markProfileChanged } from '@/profile/changes';

/** How many outfits to suggest per day. */
export const OUTFIT_COUNTS = [3, 4, 5] as const;
export type OutfitCount = (typeof OUTFIT_COUNTS)[number];

export const DEFAULT_OUTFIT_COUNT: OutfitCount = 4;

const store = createKvStore<OutfitCount>('today.count', {
  parse: (saved) => {
    const count = Number(saved);
    return OUTFIT_COUNTS.find((option) => option === count) ?? DEFAULT_OUTFIT_COUNT;
  },
  serialize: String,
  fallback: DEFAULT_OUTFIT_COUNT,
  what: 'the number of outfits',
});

export function setOutfitCount(count: OutfitCount, { fromCloud = false } = {}): void {
  if (!fromCloud && count === store.get()) return;
  store.set(count);
  if (!fromCloud) markProfileChanged();
}

export const getOutfitCount = store.get;
export const isOutfitCount = (value: unknown): value is OutfitCount => OUTFIT_COUNTS.some((count) => count === value);

export const useOutfitCount = store.useValue;
