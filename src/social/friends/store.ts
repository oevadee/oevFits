import Storage from 'expo-sqlite/kv-store';
import { useEffect, useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';
import { getSyncStatus, type CloudCallProblem } from '@/sync';

import { isFresh, type RefreshOptions } from '../fresh';
import { problemOf } from '../problems';
import * as api from './api';
import type { Account, FriendEntry } from './api';

/**
 * The owner's username and friends, as the cloud last said. Kept on the phone, so that the tab shows
 * something offline. It belongs to one account: another one starts from nothing.
 */
export type FriendsState = {
  /** Undefined until the cloud has answered once. Null when there is no username yet. */
  account: Account | null | undefined;
  friends: FriendEntry[];
  loading: boolean;
  /** Why the last attempt to load failed. What was loaded before stays. */
  problem: CloudCallProblem | null;
};

const KEY = 'social.friends';
const EMPTY: FriendsState = { account: undefined, friends: [], loading: false, problem: null };
const { subscribe, notify } = createChanges();

let state: FriendsState | null = null;
let owner: string | null = null;
let loading: Promise<void> | null = null;
/** When the cloud last answered, for the owner. */
let fetchedAt: number | null = null;

function read(): FriendsState {
  const email = getSyncStatus().email;
  if (state && owner === email) return state;
  owner = email;
  fetchedAt = null;
  state = EMPTY;
  try {
    const saved: unknown = JSON.parse(Storage.getItemSync(KEY) ?? 'null');
    if (email && typeof saved === 'object' && saved !== null && (saved as { email?: unknown }).email === email) {
      state = { ...EMPTY, ...api.storedFriends(saved) };
    }
  } catch {
    // Loads again from the cloud.
  }
  return state;
}

function set(patch: Partial<FriendsState>): void {
  state = { ...read(), ...patch };
  if (owner && ('account' in patch || 'friends' in patch)) {
    try {
      Storage.setItemSync(KEY, JSON.stringify({ email: owner, account: state.account ?? null, friends: state.friends }));
    } catch (error) {
      console.warn('Could not keep the friends', error);
    }
  }
  notify();
}

/** Asks the cloud again. Calls at the same time share one request. */
export function refreshFriends({ ifStale = false }: RefreshOptions = {}): Promise<void> {
  const asked = getSyncStatus().email;
  read();
  if (ifStale && isFresh(fetchedAt)) return loading ?? Promise.resolve();
  loading ??= (async () => {
    set({ loading: true });
    try {
      const [account, friends] = await Promise.all([api.fetchMyAccount(), api.fetchFriends()]);
      // Another account signed in meanwhile: the answer is not theirs.
      if (getSyncStatus().email !== asked) return;
      fetchedAt = Date.now();
      set({ account, friends, loading: false, problem: null });
    } catch (error) {
      if (getSyncStatus().email === asked) set({ loading: false, problem: problemOf(error) });
    }
  })().finally(() => {
    loading = null;
    // Asks again for the account that signed in meanwhile.
    if (getSyncStatus().email !== asked && getSyncStatus().email !== null) void refreshFriends();
  });
  return loading;
}

export const getFriendsState = read;

/** Loads when shown, unless the cloud answered a moment ago. */
export function useFriends(): FriendsState {
  const current = useSyncExternalStore(subscribe, read);
  useEffect(() => {
    void refreshFriends({ ifStale: true });
  }, []);
  return current;
}

/** Only the username. Asks the cloud only while it is unknown. */
export function useMyAccount(): Account | null | undefined {
  const { account } = useSyncExternalStore(subscribe, read);
  useEffect(() => {
    if (read().account === undefined && getSyncStatus().email !== null) void refreshFriends();
  }, []);
  return account;
}

export type ActionResult = 'ok' | CloudCallProblem;

async function act(task: () => Promise<unknown>): Promise<ActionResult> {
  try {
    await task();
  } catch (error) {
    return problemOf(error);
  }
  await refreshFriends();
  return 'ok';
}

export async function claimUsername(username: string): Promise<api.ClaimResult | CloudCallProblem> {
  try {
    const result = await api.claimUsername(username);
    if (result === 'ok') await refreshFriends();
    return result;
  } catch (error) {
    return problemOf(error);
  }
}

export const sendRequest = (userId: string) => act(() => api.requestFriend(userId));
export const acceptRequest = (userId: string) => act(() => api.answerRequest(userId, true));
export const declineRequest = (userId: string) => act(() => api.answerRequest(userId, false));
export const removeFriend = (userId: string) => act(() => api.removeFriend(userId));

/** For tests. */
export function resetFriends(): void {
  state = null;
  owner = null;
  loading = null;
  fetchedAt = null;
}
