import Storage from 'expo-sqlite/kv-store';
import { useEffect, useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';
import { getSyncStatus, type CloudCallProblem } from '@/sync';

import { isFresh, type RefreshOptions } from '../fresh';
import { problemOf } from '../problems';
import * as api from './api';
import type { Post } from './api';

/**
 * The posts of the owner and their friends, newest first. The first page is kept on the phone, so
 * that the tab shows the last feed it loaded while offline.
 */
export type FeedState = {
  posts: Post[];
  /** True until the cloud answered once, unless something was kept from before. */
  loading: boolean;
  loadingMore: boolean;
  /** No more pages. */
  ended: boolean;
  /** Why the first page could not be loaded. */
  problem: CloudCallProblem | null;
  /** Why the next page could not be loaded. What is shown stays. */
  moreProblem: CloudCallProblem | null;
};

/** A change to one post, or a way to work it out from the post as it is then. */
export type PostPatch = Partial<Post> | ((post: Post) => Partial<Post>);

const KEY = 'social.feed';
const EMPTY: FeedState = { posts: [], loading: true, loadingMore: false, ended: false, problem: null, moreProblem: null };
const { subscribe, notify } = createChanges();
let state: FeedState | null = null;
let owner: string | null = null;
let refreshing: Promise<void> | null = null;
/** When the cloud last gave the first page, for the owner. */
let fetchedAt: number | null = null;

function restore(): Post[] {
  const saved: unknown = JSON.parse(Storage.getItemSync(KEY) ?? 'null');
  if (typeof saved !== 'object' || saved === null) return [];
  const { email, posts } = saved as { email?: unknown; posts?: unknown };
  if (email !== owner || !Array.isArray(posts)) return [];
  return posts.flatMap((post) => api.storedPost(post) ?? []);
}

function read(): FeedState {
  const email = getSyncStatus().email;
  if (state && owner === email) return state;
  owner = email;
  fetchedAt = null;
  state = EMPTY;
  if (email) {
    try {
      const posts = restore();
      if (posts.length > 0) state = { ...EMPTY, posts };
    } catch {
      // Loads from the cloud.
    }
  }
  return state;
}

function set(patch: Partial<FeedState>, keep = false): void {
  state = { ...read(), ...patch };
  if (keep && owner) {
    try {
      Storage.setItemSync(KEY, JSON.stringify({ email: owner, posts: state.posts.slice(0, api.PAGE) }));
    } catch (error) {
      console.warn('Could not keep the feed', error);
    }
  }
  notify();
}

/** Asks the cloud for the first page again. Calls at the same time share one request. */
export function refreshFeed({ ifStale = false }: RefreshOptions = {}): Promise<void> {
  const asked = getSyncStatus().email;
  read();
  if (ifStale && isFresh(fetchedAt)) return refreshing ?? Promise.resolve();
  refreshing ??= (async () => {
    set({ loading: true });
    try {
      const posts = await api.fetchFeed();
      // Another account signed in meanwhile: the answer is not theirs.
      if (getSyncStatus().email !== asked) return;
      fetchedAt = Date.now();
      set({ posts, loading: false, ended: posts.length < api.PAGE, problem: null, moreProblem: null }, true);
    } catch (error) {
      if (getSyncStatus().email === asked) set({ loading: false, problem: problemOf(error) });
    }
  })().finally(() => {
    refreshing = null;
    // Asks again for the account that signed in meanwhile.
    if (getSyncStatus().email !== asked && getSyncStatus().email !== null) void refreshFeed();
  });
  return refreshing;
}

export async function loadMore(): Promise<void> {
  const { posts, ended, loading, loadingMore } = read();
  if (ended || loading || loadingMore || posts.length === 0) return;
  const asked = getSyncStatus().email;
  set({ loadingMore: true, moreProblem: null });
  try {
    const more = await api.fetchFeed(posts[posts.length - 1]!.createdAt);
    if (getSyncStatus().email !== asked) return;
    const known = new Set(read().posts.map(({ id }) => id));
    set({ posts: [...read().posts, ...more.filter(({ id }) => !known.has(id))], loadingMore: false, ended: more.length < api.PAGE });
  } catch (error) {
    if (getSyncStatus().email === asked) set({ loadingMore: false, moreProblem: problemOf(error) });
  }
}

/** Puts a newer version of one post in place, such as after a heart. */
export function updatePost(id: string, patch: PostPatch): void {
  const current = read();
  if (!current.posts.some((post) => post.id === id)) return;
  set(
    { posts: current.posts.map((post) => (post.id === id ? { ...post, ...(typeof patch === 'function' ? patch(post) : patch) } : post)) },
    true,
  );
}

export function removePost(id: string): void {
  const current = read();
  if (!current.posts.some((post) => post.id === id)) return;
  set({ posts: current.posts.filter((post) => post.id !== id) }, true);
}

export const getFeed = read;

/** Loads when shown, unless the cloud answered a moment ago. */
export function useFeed(): FeedState {
  const current = useSyncExternalStore(subscribe, read);
  useEffect(() => {
    void refreshFeed({ ifStale: true });
  }, []);
  return current;
}

/**
 * Hearts at once, and takes only this heart back when the cloud says no, so that what changed
 * meanwhile stays. `apply` changes the post where it is shown; by default in the feed.
 */
export async function toggleHeart(
  post: Post,
  apply: (patch: PostPatch) => void = (patch) => updatePost(post.id, patch),
): Promise<CloudCallProblem | null> {
  const on = !post.hearted;
  const step = on ? 1 : -1;
  apply({ hearted: on, hearts: Math.max(0, post.hearts + step) });
  try {
    const hearts = await api.setHeart(post.id, on);
    apply({ hearted: on, hearts });
    return null;
  } catch (error) {
    apply((current) => (current.hearted === on ? { hearted: !on, hearts: Math.max(0, current.hearts - step) } : {}));
    return problemOf(error);
  }
}

/** For tests. */
export function resetFeed(): void {
  state = null;
  owner = null;
  refreshing = null;
  fetchedAt = null;
}
