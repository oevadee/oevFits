import { useEffect, useState } from 'react';

import { SUPABASE_URL, supabase } from '../supabase';

/** Links last an hour; one older than 45 minutes is asked for again. */
const LIFETIME = 60 * 60;
const FRESH_FOR = 45 * 60 * 1000;
const cache = new Map<string, { url: string; at: number }>();
const listeners = new Set<() => void>();

const key = (bucket: string, path: string) => `${bucket}:${path}`;

/** Paths asked for in the same moment go out together, so a grid of 60 tiles is one request. */
const queued = new Map<string, Set<string>>();
let flushing: ReturnType<typeof setTimeout> | null = null;
const inFlight = new Set<string>();

function sign(bucket: string, paths: string[]) {
  const now = Date.now();
  for (const path of paths) {
    const hit = cache.get(key(bucket, path));
    if ((hit && now - hit.at <= FRESH_FOR) || inFlight.has(key(bucket, path))) continue;
    if (!queued.has(bucket)) queued.set(bucket, new Set());
    queued.get(bucket)!.add(path);
  }
  if (flushing || queued.size === 0) return;
  flushing = setTimeout(() => {
    flushing = null;
    const batches = [...queued.entries()];
    queued.clear();
    for (const [name, set] of batches) {
      const all = [...set];
      all.forEach((path) => inFlight.add(key(name, path)));
      for (let i = 0; i < all.length; i += 100) {
        const chunk = all.slice(i, i + 100);
        void supabase.storage.from(name).createSignedUrls(chunk, LIFETIME).then(({ data }) => {
          const at = Date.now();
          for (const item of data ?? []) {
            if (item.signedUrl && item.path) cache.set(key(name, item.path), { url: item.signedUrl, at });
          }
        }).finally(() => {
          chunk.forEach((path) => inFlight.delete(key(name, path)));
          listeners.forEach((listener) => listener());
        });
      }
    }
  }, 0);
}

/**
 * Signed links for private files, by path. Garment photos live at <owner id>/<path>; the files of a
 * post already start with the owner's id.
 */
export function useSignedUrls(bucket: 'garments' | 'posts', paths: readonly (string | null | undefined)[]): (path: string | null | undefined) => string | undefined {
  // Joined, so that a new array with the same paths asks for nothing.
  const joined = paths.filter((path): path is string => !!path).join('\n');
  const [, setTick] = useState(0);
  useEffect(() => {
    const listener = () => setTick((tick) => tick + 1);
    listeners.add(listener);
    if (joined) sign(bucket, joined.split('\n'));
    return () => void listeners.delete(listener);
  }, [bucket, joined]);
  return (path) => (path ? cache.get(key(bucket, path))?.url : undefined);
}

/** Profile pictures are public. */
export const avatarUrl = (path: string | null) => (path ? `${SUPABASE_URL}/storage/v1/object/public/avatars/${path}` : undefined);
