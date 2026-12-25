import { DEFAULT_OUTFIT_COUNT, OUTFIT_COUNTS, type OutfitCount } from '@oevfits/core/outfits/today/counts';

import { createKvStore } from '@/db/kv';
import { markProfileChanged } from '@/profile/changes';


export * from '@oevfits/core/outfits/today/counts';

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

export const useOutfitCount = store.useValue;
