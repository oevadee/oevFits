import { createKvStore } from '@/db/kv';
import { CATEGORIES, type Category } from '@/wardrobe/types';

import { markProfileChanged } from './changes';

/**
 * The categories an account uses. Switched off ones are left out of the Add grid and the wardrobe
 * filter; clothes already in them stay. Null until the owner chooses, in onboarding or in Settings.
 */
const KEY = 'profile.categories';

/** What the app had before women's clothes came in. An account that never chose keeps these. */
export const CLASSIC: readonly Category[] = [
  'tshirt', 'shirt', 'sweater', 'hoodie', 'jacket', 'pants', 'shorts', 'socks', 'shoes', 'hat', 'beanie',
];

export const PRESETS = {
  menswear: CLASSIC,
  womenswear: [
    'tshirt', 'top', 'shirt', 'sweater', 'cardigan', 'hoodie', 'jacket', 'coat', 'dress', 'pants', 'skirt', 'shorts',
    'tights', 'socks', 'shoes', 'heels', 'flats', 'boots', 'beanie', 'handbag',
  ],
  everything: CATEGORIES,
} as const satisfies Record<string, readonly Category[]>;
export type Preset = keyof typeof PRESETS;

/** Without these there is no outfit: something on top, something below, and shoes. */
export const ESSENTIAL_SLOTS = ['base', 'bottom', 'shoes'] as const;

const isCategory = (value: unknown): value is Category => CATEGORIES.some((category) => category === value);

/** In the wardrobe's order, without unknown or repeated ones. */
export const tidy = (values: readonly unknown[]): Category[] => CATEGORIES.filter((category) => values.includes(category));

/** What the cloud row holds, as this build understands it. */
export function categoriesFrom(value: unknown): Category[] | null {
  return Array.isArray(value) ? tidy(value.filter(isCategory)) : null;
}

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

/** The categories in use: the chosen ones, or else the classic ones and whatever already holds clothes. */
export function enabledCategories(chosen: readonly Category[] | null, owned: Iterable<Category> = []): Category[] {
  return chosen ? [...chosen] : tidy([...CLASSIC, ...owned]);
}

/** Switches one on or off, starting from what is in use now. */
export function toggleCategory(category: Category, on: boolean, owned: Iterable<Category> = []): void {
  const now = enabledCategories(read(), owned);
  setCategories(on ? [...now, category] : now.filter((other) => other !== category));
}

/** For tests and after another account came to this phone. */
export const resetCategories = store.reset;
