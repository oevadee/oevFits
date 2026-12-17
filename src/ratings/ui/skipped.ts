import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';

// Only yesterday is ever asked about, so the last skipped day is all there is to remember.
const KEY = 'ratings.skipped';

const { subscribe, notify } = createChanges();
let current: string | null | undefined;

function read(): string | null {
  if (current !== undefined) return current;
  try {
    current = Storage.getItemSync(KEY);
  } catch (error) {
    console.warn('Could not read the skipped day', error);
    current = null;
  }
  return current;
}

/** Stops asking about this day. It can still be rated from History. */
export function skipRating(date: string): void {
  current = date;
  try {
    Storage.setItemSync(KEY, date);
  } catch (error) {
    console.warn('Could not save the skipped day', error);
  }
  notify();
}

export const useSkippedDate = (): string | null => useSyncExternalStore(subscribe, read);
