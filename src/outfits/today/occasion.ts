import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';
import { OCCASIONS, type Occasion } from '@/wardrobe/types';

/** Today's occasion. Null is All. It starts as All again each morning, and stays on this phone. */
type Saved = { date: string; occasion: Occasion };

const KEY = 'today.occasion';
const { subscribe, notify } = createChanges();
let current: Saved | null | undefined;

function read(): Saved | null {
  if (current !== undefined) return current;
  try {
    const saved = JSON.parse(Storage.getItemSync(KEY) ?? 'null') as Partial<Saved> | null;
    current = saved && typeof saved.date === 'string' && OCCASIONS.some((occasion) => occasion === saved.occasion)
      ? { date: saved.date, occasion: saved.occasion! }
      : null;
  } catch (error) {
    console.warn('Could not read the occasion', error);
    current = null;
  }
  return current;
}

export function setOccasion(date: string, occasion: Occasion | null): void {
  current = occasion === null ? null : { date, occasion };
  try {
    Storage.setItemSync(KEY, JSON.stringify(current));
  } catch (error) {
    console.warn('Could not save the occasion', error);
  }
  notify();
}

export function getOccasion(date: string): Occasion | null {
  const saved = read();
  return saved?.date === date ? saved.occasion : null;
}

export function useOccasion(date: string): Occasion | null {
  const saved = useSyncExternalStore(subscribe, read);
  return saved?.date === date ? saved.occasion : null;
}

/** For tests. */
export function resetOccasion(): void {
  current = undefined;
}
