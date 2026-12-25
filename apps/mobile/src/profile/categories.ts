import { categoriesFrom, enabledCategories, tidy } from '@oevfits/core/profile/categoryRules';
import type { Category } from '@oevfits/core/wardrobe/types';

import { createKvStore } from '@/db/kv';

import { markProfileChanged } from './changes';

export * from '@oevfits/core/profile/categoryRules';

/**
 * The categories an account uses. Switched off ones are left out of the Add grid and the wardrobe
 * filter; clothes already in them stay. Null until the owner chooses, in onboarding or in Settings.
 */
const KEY = 'profile.categories';

const store = createKvStore<readonly Category[] | null>(KEY, {
  parse: (saved) => categoriesFrom(JSON.parse(saved ?? 'null')),
  serialize: (categories) => JSON.stringify(categories),
  fallback: null,
  what: 'the categories',
});
const read = store.get;

export function setCategories(categories: readonly Category[] | null, { fromCloud = false } = {}): void {
  const next = categories === null ? null : tidy(categories);
  if (JSON.stringify(next) === JSON.stringify(read())) return;
  store.set(next);
  if (!fromCloud) markProfileChanged();
}

/** Null until the owner chose. */
export const getChosenCategories = store.get;
export const useChosenCategories = store.useValue;

/** Switches one on or off, starting from what is in use now. */
export function toggleCategory(category: Category, on: boolean, owned: Iterable<Category> = []): void {
  const now = enabledCategories(read(), owned);
  setCategories(on ? [...now, category] : now.filter((other) => other !== category));
}

/** For tests and after another account came to this phone. */
export const resetCategories = store.reset;
