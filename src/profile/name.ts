import { createKvStore } from '@/db/kv';

import { markProfileChanged } from './changes';

/** What the owner likes to be called. Empty until they say. */
const MAX = 40;

const store = createKvStore('profile.name', {
  parse: (saved) => saved ?? '',
  serialize: (name: string) => name,
  fallback: '',
  what: 'the name',
});

export function setDisplayName(name: string, { fromCloud = false } = {}): void {
  const next = name.trim().slice(0, MAX);
  if (next === store.get()) return;
  store.set(next);
  if (!fromCloud) markProfileChanged();
}

export const getDisplayName = store.get;
export const useDisplayName = store.useValue;

/** For tests and after another account came to this phone. */
export const resetDisplayName = store.reset;
