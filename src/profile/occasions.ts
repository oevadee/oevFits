import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';
import type { Occasion } from '@/wardrobe/types';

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
const KEY = 'profile.occasions';

const { subscribe, notify } = createChanges();
let current: boolean | null = null;

function read(): boolean {
  if (current !== null) return current;
  try {
    current = Storage.getItemSync(KEY) === '1';
  } catch (error) {
    console.warn('Could not read the occasions setting', error);
    current = false;
  }
  return current;
}

export function setOccasionsEnabled(on: boolean, { fromCloud = false } = {}): void {
  if (on === read()) return;
  current = on;
  try {
    Storage.setItemSync(KEY, on ? '1' : '0');
  } catch (error) {
    console.warn('Could not save the occasions setting', error);
  }
  if (!fromCloud) markProfileChanged();
  notify();
}

export const getOccasionsEnabled = (): boolean => read();
export const useOccasionsEnabled = (): boolean => useSyncExternalStore(subscribe, read);

/** For tests and after another account came to this phone. */
export function resetOccasionsEnabled(): void {
  current = null;
}
