import type { SyncStatus } from '@/sync';

/**
 * Onboarding runs once per account: when it is signed in and synced, has never chosen its categories,
 * and holds no clothes. An account that had clothes before keeps going as it was. Finishing or
 * skipping onboarding chooses the categories, so it never comes back.
 */
export function needsOnboarding({ sync, chosen, garments }: {
  sync: Pick<SyncStatus, 'configured' | 'email' | 'lastSyncedAt'>;
  chosen: readonly unknown[] | null;
  /** Null while loading. */
  garments: number | null;
}): boolean {
  return sync.configured && sync.email !== null && sync.lastSyncedAt !== null && chosen === null && garments === 0;
}
