import Storage from 'expo-sqlite/kv-store';

import { createChanges } from '@/db/changes';

/**
 * The settings that belong to the account, not to this phone: they follow it to a new phone through
 * sync. Each setting keeps its own value; this keeps when any of them last changed here.
 */
const UPDATED_KEY = 'profile.updated_at';
const DIRTY_KEY = 'profile.dirty';

const { subscribe, notify } = createChanges();

/** Sync listens, to send the change. */
export const subscribeProfile = subscribe;

function read(key: string): string | null {
  try {
    return Storage.getItemSync(key);
  } catch (error) {
    console.warn('Could not read the profile', error);
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    Storage.setItemSync(key, value);
  } catch (error) {
    console.warn('Could not save the profile', error);
  }
}

/** When a setting of the account last changed on this phone, or came from the cloud. 0 means never. */
export const profileUpdatedAt = (): number => Number(read(UPDATED_KEY)) || 0;
/** Changed here, and not in the cloud yet. */
export const isProfileDirty = (): boolean => read(DIRTY_KEY) === '1';

/** Call after the owner changed a setting of the account. */
export function markProfileChanged(now = Date.now()): void {
  // Never back in time, also when the clock was put back.
  write(UPDATED_KEY, String(Math.max(now, profileUpdatedAt() + 1)));
  write(DIRTY_KEY, '1');
  notify();
}

/** After a sync: what is here is what the cloud has, as of `updatedAt`. */
export function markProfileSynced(updatedAt: number): void {
  write(UPDATED_KEY, String(updatedAt));
  write(DIRTY_KEY, '0');
}
