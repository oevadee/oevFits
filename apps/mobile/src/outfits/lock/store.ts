import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import type { Garment, Slot } from '@oevfits/core/wardrobe/types';

import { createKvStore } from '@/db/kv';
import { markProfileChanged } from '@/profile/changes';

/**
 * Locked in: garments that every outfit wears until the owner unlocks them. One per slot, so a new
 * lock in a slot takes the place of the old one. Synced with the account's profile.
 */
export type Lock = { id: string; slot: Slot };

const NONE: readonly Lock[] = [];

export function isLock(value: unknown): value is Lock {
  return (
    typeof value === 'object' && value !== null &&
    typeof (value as Lock).id === 'string' && typeof (value as Lock).slot === 'string'
  );
}

const store = createKvStore<readonly Lock[]>('today.locked', {
  parse: (json) => {
    const saved: unknown = JSON.parse(json ?? '[]');
    return Array.isArray(saved) ? saved.filter(isLock) : NONE;
  },
  serialize: (locks) => JSON.stringify(locks),
  fallback: NONE,
  what: 'the locked clothes',
});
const read = store.get;

function write(locks: readonly Lock[], fromCloud = false): void {
  store.set(locks);
  if (!fromCloud) markProfileChanged();
}

/** What another phone of the account locked in. */
export function setLocksFromCloud(locks: readonly Lock[]): void {
  if (JSON.stringify(locks) !== JSON.stringify(read())) write(locks, true);
}

export const getLocks = store.get;

/** A dress takes the place of a base and a bottom, so it cannot be worn with either. */
const CLASHING: Partial<Record<Slot, readonly Slot[]>> = { dress: ['base', 'bottom'], base: ['dress'], bottom: ['dress'] };

/**
 * Locks a garment in. Returns the locks it replaced: the one in the same slot, or the ones a dress
 * cannot be worn with.
 */
export function lockIn(garment: Pick<Garment, 'id' | 'category'>): Lock[] {
  const { slot } = CATEGORY_INFO[garment.category];
  const gone = new Set<Slot>([slot, ...(CLASHING[slot] ?? [])]);
  const locks = read();
  const replaced = locks.filter((lock) => gone.has(lock.slot) && lock.id !== garment.id);
  write([...locks.filter((lock) => !gone.has(lock.slot)), { id: garment.id, slot }]);
  return replaced;
}

export function unlock(id: string): void {
  const locks = read();
  if (locks.some((lock) => lock.id === id)) write(locks.filter((lock) => lock.id !== id));
}

export function unlockAll(): void {
  if (read().length > 0) write(NONE);
}

export const useLocks = store.useValue;

export const isLockedIn = (locks: readonly Lock[], id: string): boolean => locks.some((lock) => lock.id === id);

/** For tests. */
export const resetLocks = store.reset;
