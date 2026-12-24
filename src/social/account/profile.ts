import type { Person, SaveProfileResult } from 'oev-design-system/tokens';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { createChanges } from '@/db/changes';
import { PROFILE_KEY, readKv, writeKv } from '@/db/kv';
import { forgetLegacyName } from '@/profile/name';
import { avatarUrl, callCloud, getSyncStatus, useSyncStatus } from '@/sync';
import { needsSignIn } from '@/sync/ui/words';

import { isFresh, type RefreshOptions } from '../fresh';
import { refreshFriends } from '../friends/store';
import { problemOf } from '../problems';

/**
 * Who the owner is: name, username and picture, the same in every oev app. The cloud has them; this phone keeps a
 * copy for one account, so that they show offline.
 */
export type OwnProfile = { name: string | null; username: string | null; avatarPath: string | null };

const WHAT = 'the profile of the account';
const { subscribe, notify } = createChanges();

let owner: string | null = null;
/** Undefined until the cloud has answered once. */
let profile: OwnProfile | undefined;
let fetchedAt: number | null = null;
/** Counts what was asked for and what changed here, so that an answer from before is dropped. */
let latest = 0;
let loading: Promise<void> | null = null;

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** An answer of `my_profile`, or the copy of one. */
function toProfile(value: unknown): OwnProfile | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { displayName, username, avatarPath } = value as Record<string, unknown>;
  return { name: text(displayName), username: text(username), avatarPath: text(avatarPath) };
}

function storedFor(userId: string): OwnProfile | undefined {
  try {
    const saved: unknown = JSON.parse(readKv(PROFILE_KEY, WHAT) ?? 'null');
    return (saved as { userId?: unknown } | null)?.userId === userId ? toProfile(saved) : undefined;
  } catch {
    return undefined;
  }
}

/** The copy of whoever is signed in now. */
function read(): OwnProfile | undefined {
  const { userId } = getSyncStatus();
  if (owner !== userId) {
    owner = userId;
    profile = userId === null ? undefined : storedFor(userId);
    fetchedAt = null;
    loading = null;
    latest += 1;
  }
  return profile;
}

function set(next: OwnProfile): void {
  profile = next;
  const { name: displayName, username, avatarPath } = next;
  writeKv(PROFILE_KEY, JSON.stringify({ userId: owner, displayName, username, avatarPath }), WHAT);
  if (displayName !== null) forgetLegacyName();
  notify();
}

/** Asks the cloud again. Without an answer, what was known stays. */
export function refreshProfile({ ifStale = false }: RefreshOptions = {}): Promise<void> {
  read();
  if (owner === null) return Promise.resolve();
  if (ifStale && (loading || isFresh(fetchedAt))) return loading ?? Promise.resolve();
  const asked = ++latest;
  const request = callCloud<unknown>('my_profile')
    .then((answer) => {
      read();
      const next = toProfile(answer);
      if (asked !== latest || !next) return;
      fetchedAt = Date.now();
      set(next);
    })
    .catch(() => {
      // Offline or no answer. It is asked again when the app comes back, or after the next sync.
    })
    .finally(() => {
      if (loading === request) loading = null;
    });
  loading = request;
  return request;
}

/** What the owner just changed. An answer from before the change must not undo it. */
function change(asker: string | null, patch: Partial<OwnProfile>): void {
  const known = read();
  if (owner === null || owner !== asker) return;
  latest += 1;
  set({ name: null, username: null, avatarPath: null, ...known, ...patch });
}

/** For a `ProfileForm`. Also makes the owner somebody whom friends in oevFits can find. */
export async function saveProfile({ name, username }: { name: string; username: string }): Promise<SaveProfileResult> {
  const asker = getSyncStatus().userId;
  try {
    const answer = await callCloud<unknown>('save_profile', { p_username: username, p_display_name: name });
    if (answer === 'taken' || answer === 'bad-username' || answer === 'bad-name') return answer;
    if (answer !== 'ok') return 'unavailable';
  } catch (error) {
    return problemOf(error) === 'offline' ? 'offline' : 'unavailable';
  }
  change(asker, { name, username });
  await refreshFriends();
  return 'ok';
}

/** After `set_avatar`, for whoever asked for it. */
export const avatarChanged = (asker: string | null, avatarPath: string | null): void => change(asker, { avatarPath });

/** Undefined while it was never loaded. Asks when shown, unless the cloud answered a moment ago. */
export function useOwnProfile(): OwnProfile | undefined {
  const { userId } = useSyncStatus();
  useEffect(() => {
    void refreshProfile({ ifStale: true });
  }, [userId]);
  return useSyncExternalStore(subscribe, read);
}

/** Once, in the root layout: asks after signing in, when the app comes back and after a sync, as another app may have changed it. */
export function useProfileUpdates(): void {
  const { userId, lastSyncedAt } = useSyncStatus();
  useEffect(() => {
    void refreshProfile({ ifStale: true });
  }, [userId, lastSyncedAt]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshProfile();
    });
    return () => listener.remove();
  }, []);
}

/** The owner as the design system shows people. Null when signed out, undefined while never loaded. */
export function usePerson(): Person | null | undefined {
  const status = useSyncStatus();
  const known = useSyncExternalStore(subscribe, read);
  const id = status.configured && !needsSignIn(status) ? status.userId : null;
  return useMemo(() => {
    if (id === null) return null;
    if (!known) return undefined;
    const { name, username, avatarPath } = known;
    return { id, name, username, pictureUrl: avatarPath && avatarUrl(avatarPath), pictureKey: avatarPath ?? undefined };
  }, [id, known]);
}

/** For tests. */
export function resetProfile(): void {
  owner = null;
  profile = undefined;
  fetchedAt = null;
  loading = null;
  latest += 1;
}
