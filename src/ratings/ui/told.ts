import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';

const KEY = 'ratings.told';

const { subscribe, notify } = createChanges();
let showing = false;

/**
 * After the very first rating, says why today's outfits stay as they are. It stays until the next
 * rating or the next start, and never comes back.
 */
export function tellOnce(): void {
  try {
    showing = Storage.getItemSync(KEY) === null;
    if (showing) Storage.setItemSync(KEY, 'yes');
  } catch (error) {
    console.warn('Could not remember what was said', error);
    showing = false;
  }
  notify();
}

export const useTold = (): boolean => useSyncExternalStore(subscribe, () => showing);
