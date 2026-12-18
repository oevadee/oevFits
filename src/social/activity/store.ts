import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { createChanges } from '@/db/changes';
import { getSyncStatus, useSyncStatus, type CloudCallProblem } from '@/sync';

import { isFresh, type RefreshOptions } from '../fresh';
import { problemOf } from '../problems';
import * as api from './api';
import type { ActivityItem } from './api';

/**
 * How much is new in Activity, for the dot on the heart and the badge on the Friends tab. There are no
 * alerts or banners: it is asked for when the app comes to the front and when Friends is shown.
 */
const { subscribe, notify } = createChanges();
let unseen = 0;
let asking: Promise<void> | null = null;
/** When the cloud last answered, and for whom. */
let fetched: { email: string; at: number } | null = null;

export function refreshUnseen({ ifStale = false }: RefreshOptions = {}): Promise<void> {
  const email = getSyncStatus().email;
  if (email === null) {
    fetched = null;
    if (unseen !== 0) {
      unseen = 0;
      notify();
    }
    return Promise.resolve();
  }
  if (ifStale && fetched?.email === email && isFresh(fetched.at)) return asking ?? Promise.resolve();
  asking ??= api
    .fetchUnseen()
    .then((count) => {
      if (getSyncStatus().email !== email) return;
      fetched = { email, at: Date.now() };
      if (count !== unseen) {
        unseen = count;
        notify();
      }
    })
    .catch(() => {
      // Offline: the dot stays as it was.
    })
    .finally(() => {
      asking = null;
    });
  return asking;
}

const getUnseen = () => unseen;

export const useUnseen = (): number => useSyncExternalStore(subscribe, getUnseen);

/** Once, where the tabs are. Asks again whenever the app comes back. */
export function useUnseenUpdates(): void {
  const email = useSyncStatus().email;
  useEffect(() => {
    void refreshUnseen();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshUnseen();
    });
    return () => listener.remove();
  }, [email]);
}

/** Loads the list, and marks everything as seen once it is shown. */
export async function loadActivity(): Promise<{ items: ActivityItem[] } | { problem: CloudCallProblem }> {
  try {
    const items = await api.fetchActivity();
    api.markSeen().then(
      () => {
        unseen = 0;
        notify();
        // Open requests still count until they are answered.
        void refreshUnseen();
      },
      () => {},
    );
    return { items };
  } catch (error) {
    return { problem: problemOf(error) };
  }
}

/** For tests. */
export function resetUnseen(): void {
  unseen = 0;
  asking = null;
  fetched = null;
}
