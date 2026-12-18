import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';
import { markProfileChanged } from '@/profile/changes';

/** How many outfits to suggest per day. */
export const OUTFIT_COUNTS = [3, 4, 5] as const;
export type OutfitCount = (typeof OUTFIT_COUNTS)[number];

const KEY = 'today.count';
export const DEFAULT_OUTFIT_COUNT: OutfitCount = 4;
const DEFAULT = DEFAULT_OUTFIT_COUNT;

const { subscribe, notify } = createChanges();
let current: OutfitCount | null = null;

function read(): OutfitCount {
  if (current !== null) return current;
  try {
    const saved = Number(Storage.getItemSync(KEY));
    current = OUTFIT_COUNTS.find((count) => count === saved) ?? DEFAULT;
  } catch (error) {
    console.warn('Could not read the number of outfits', error);
    current = DEFAULT;
  }
  return current;
}

export function setOutfitCount(count: OutfitCount, { fromCloud = false } = {}): void {
  if (!fromCloud && count === read()) return;
  current = count;
  try {
    Storage.setItemSync(KEY, String(count));
  } catch (error) {
    console.warn('Could not save the number of outfits', error);
  }
  if (!fromCloud) markProfileChanged();
  notify();
}

export const getOutfitCount = (): OutfitCount => read();
export const isOutfitCount = (value: unknown): value is OutfitCount => OUTFIT_COUNTS.some((count) => count === value);

export const useOutfitCount = (): OutfitCount => useSyncExternalStore(subscribe, read);
