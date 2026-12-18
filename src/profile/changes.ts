import { createChanges } from '@/db/changes';
import { readKv, writeKv } from '@/db/kv';

/**
 * The settings that belong to the account, not to this phone: they follow it to a new phone through
 * sync. Each setting keeps its own value; this keeps when any of them last changed here.
 */
const UPDATED_KEY = 'profile.updated_at';
const DIRTY_KEY = 'profile.dirty';
const WHAT = 'the profile';

const { subscribe, notify } = createChanges();

/** Sync listens, to send the change. */
export const subscribeProfile = subscribe;

const read = (key: string): string | null => readKv(key, WHAT);
const write = (key: string, value: string): void => void writeKv(key, value, WHAT);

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
