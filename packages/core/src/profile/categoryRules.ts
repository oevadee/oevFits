import { CATEGORIES, type Category, type Slot } from '../wardrobe/types';

/** Which categories an account uses, without knowing where the choice is kept, so that the phone and the web share it. */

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

/** The categories in use: the chosen ones, or else the classic ones and whatever already holds clothes. */
export function enabledCategories(chosen: readonly Category[] | null, owned: Iterable<Category> = []): Category[] {
  return chosen ? [...chosen] : tidy([...CLASSIC, ...owned]);
}

/** For the switches. Grouped by what they are for, in the order of getting dressed. */
export const CATEGORY_GROUPS: { title: string; slots: readonly Slot[] }[] = [
  { title: 'Tops', slots: ['base'] },
  { title: 'Dresses', slots: ['dress'] },
  { title: 'Layers', slots: ['mid', 'outer'] },
  { title: 'Bottoms', slots: ['bottom'] },
  { title: 'Socks and tights', slots: ['socks'] },
  { title: 'Shoes', slots: ['shoes'] },
  { title: 'Headwear', slots: ['head'] },
  { title: 'Bags', slots: ['bag'] },
];

const owning = (count: number) => (count === 1 ? '1 garment' : `${count} garments`);

/** Beside a switch: what the account has in that category. Null for nothing. */
export const ownedNote = (count: number, on: boolean): string | null =>
  count === 0 ? null : on ? owning(count) : `${owning(count)}, still in your wardrobe`;
