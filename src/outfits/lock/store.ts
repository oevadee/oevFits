import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';
import { markProfileChanged } from '@/profile/changes';
import { CATEGORY_INFO } from '@/wardrobe/categories';
import type { Garment, Slot } from '@/wardrobe/types';

/**
 * Locked in: garments that every outfit wears until the owner unlocks them. One per slot, so a new
 * lock in a slot takes the place of the old one. Kept on this phone for now.
 */
export type Lock = { id: string; slot: Slot };

const KEY = 'today.locked';
const NONE: readonly Lock[] = [];

const { subscribe, notify } = createChanges();
let current: readonly Lock[] | null = null;

export function isLock(value: unknown): value is Lock {
  return (
    typeof value === 'object' && value !== null &&
    typeof (value as Lock).id === 'string' && typeof (value as Lock).slot === 'string'
  );
}

function read(): readonly Lock[] {
  if (current !== null) return current;
  try {
    const saved: unknown = JSON.parse(Storage.getItemSync(KEY) ?? '[]');
    current = Array.isArray(saved) ? saved.filter(isLock) : NONE;
  } catch (error) {
    console.warn('Could not read the locked clothes', error);
    current = NONE;
  }
  return current;
}

function write(locks: readonly Lock[], fromCloud = false): void {
  current = locks;
  try {
    Storage.setItemSync(KEY, JSON.stringify(locks));
  } catch (error) {
    console.warn('Could not save the locked clothes', error);
  }
  if (!fromCloud) markProfileChanged();
  notify();
}

/** What another phone of the account locked in. */
export function setLocksFromCloud(locks: readonly Lock[]): void {
  if (JSON.stringify(locks) !== JSON.stringify(read())) write(locks, true);
}

export const getLocks = (): readonly Lock[] => read();

/** Locks a garment in. Returns the lock it replaced in the same slot, if there was one. */
export function lockIn(garment: Pick<Garment, 'id' | 'category'>): Lock | null {
  const { slot } = CATEGORY_INFO[garment.category];
  const locks = read();
  const replaced = locks.find((lock) => lock.slot === slot && lock.id !== garment.id) ?? null;
  write([...locks.filter((lock) => lock.slot !== slot), { id: garment.id, slot }]);
  return replaced;
}

export function unlock(id: string): void {
  const locks = read();
  if (locks.some((lock) => lock.id === id)) write(locks.filter((lock) => lock.id !== id));
}

export function unlockAll(): void {
  if (read().length > 0) write(NONE);
}

export const useLocks = (): readonly Lock[] => useSyncExternalStore(subscribe, read);

export const isLockedIn = (locks: readonly Lock[], id: string): boolean => locks.some((lock) => lock.id === id);

/** For tests. */
export function resetLocks(): void {
  current = null;
}
