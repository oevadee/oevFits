import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';

/** How many outfits to suggest per day. */
export const OUTFIT_COUNTS = [3, 4, 5] as const;
export type OutfitCount = (typeof OUTFIT_COUNTS)[number];

const KEY = 'today.count';
const DEFAULT: OutfitCount = 4;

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

export function setOutfitCount(count: OutfitCount): void {
  current = count;
  try {
    Storage.setItemSync(KEY, String(count));
  } catch (error) {
    console.warn('Could not save the number of outfits', error);
  }
  notify();
}

export const useOutfitCount = (): OutfitCount => useSyncExternalStore(subscribe, read);
