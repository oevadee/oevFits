import Storage from 'expo-sqlite/kv-store';
import { useEffect, useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';
import { CloudCallError, getSyncStatus, type CloudCallProblem } from '@/sync';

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
  problem: CloudCallProblem | null;
};

const KEY = 'social.feed';
const EMPTY: FeedState = { posts: [], loading: true, loadingMore: false, ended: false, problem: null };
const { subscribe, notify } = createChanges();
let state: FeedState | null = null;
let owner: string | null = null;
let refreshing: Promise<void> | null = null;

function read(): FeedState {
  const email = getSyncStatus().email;
  if (state && owner === email) return state;
  owner = email;
  state = EMPTY;
  try {
    const saved = JSON.parse(Storage.getItemSync(KEY) ?? 'null') as { email?: string; posts?: Post[] } | null;
    if (saved && email && saved.email === email && Array.isArray(saved.posts)) state = { ...EMPTY, posts: saved.posts };
  } catch {
    // Loads from the cloud.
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

const problemOf = (error: unknown): CloudCallProblem => (error instanceof CloudCallError ? error.problem : 'unavailable');

export function refreshFeed(): Promise<void> {
  refreshing ??= (async () => {
    set({ loading: true });
    try {
      const posts = await api.fetchFeed();
      set({ posts, loading: false, ended: posts.length < api.PAGE, problem: null }, true);
    } catch (error) {
      set({ loading: false, problem: problemOf(error) });
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function loadMore(): Promise<void> {
  const { posts, ended, loading, loadingMore } = read();
  if (ended || loading || loadingMore || posts.length === 0) return;
  set({ loadingMore: true });
  try {
    const more = await api.fetchFeed(posts[posts.length - 1]!.createdAt);
    const known = new Set(posts.map(({ id }) => id));
    set({ posts: [...read().posts, ...more.filter(({ id }) => !known.has(id))], loadingMore: false, ended: more.length < api.PAGE });
  } catch (error) {
    set({ loadingMore: false, problem: problemOf(error) });
  }
}

/** Puts a newer version of one post in place, such as after a heart. */
export function updatePost(id: string, patch: Partial<Post>): void {
  const current = read();
  if (!current.posts.some((post) => post.id === id)) return;
  set({ posts: current.posts.map((post) => (post.id === id ? { ...post, ...patch } : post)) }, true);
}

export function removePost(id: string): void {
  set({ posts: read().posts.filter((post) => post.id !== id) }, true);
}

export const getFeed = read;

export function useFeed(): FeedState {
  const current = useSyncExternalStore(subscribe, read);
  useEffect(() => {
    void refreshFeed();
  }, []);
  return current;
}

/** Hearts at once, and goes back when the cloud says no. */
export async function toggleHeart(post: Post): Promise<CloudCallProblem | null> {
  const on = !post.hearted;
  updatePost(post.id, { hearted: on, hearts: Math.max(0, post.hearts + (on ? 1 : -1)) });
  try {
    const hearts = await api.setHeart(post.id, on);
    updatePost(post.id, { hearted: on, hearts });
    return null;
  } catch (error) {
    updatePost(post.id, { hearted: post.hearted, hearts: post.hearts });
    return problemOf(error);
  }
}

/** For tests. */
export function resetFeed(): void {
  state = null;
  owner = null;
  refreshing = null;
}
