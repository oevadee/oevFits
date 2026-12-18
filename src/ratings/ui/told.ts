import { useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';
import { loadKv, writeKv } from '@/db/kv';

const KEY = 'ratings.told';
const WHAT = 'what was said';

const { subscribe, notify } = createChanges();
let showing = false;

/**
 * After the very first rating, says why today's outfits stay as they are. It stays until the next
 * rating or the next start, and never comes back.
 */
export function tellOnce(): void {
  // When it cannot be read or saved, say nothing: better silent than saying it on every rating.
  const first = loadKv(KEY, { parse: (saved) => saved === null, fallback: false, what: WHAT });
  showing = first && writeKv(KEY, 'yes', WHAT);
  notify();
}

export const useTold = (): boolean => useSyncExternalStore(subscribe, () => showing);
