import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';

import { markProfileChanged } from './changes';

/** What the owner likes to be called. Empty until they say. */
const KEY = 'profile.name';
const MAX = 40;

const { subscribe, notify } = createChanges();
let current: string | null = null;

function read(): string {
  if (current !== null) return current;
  try {
    current = Storage.getItemSync(KEY) ?? '';
  } catch (error) {
    console.warn('Could not read the name', error);
    current = '';
  }
  return current;
}

export function setDisplayName(name: string, { fromCloud = false } = {}): void {
  const next = name.trim().slice(0, MAX);
  if (next === read()) return;
  current = next;
  try {
    Storage.setItemSync(KEY, next);
  } catch (error) {
    console.warn('Could not save the name', error);
  }
  if (!fromCloud) markProfileChanged();
  notify();
}

export const getDisplayName = (): string => read();
export const useDisplayName = (): string => useSyncExternalStore(subscribe, read);

/** For tests and after another account came to this phone. */
export function resetDisplayName(): void {
  current = null;
}
