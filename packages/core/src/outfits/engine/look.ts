import { CATEGORY_INFO } from '../../wardrobe/categories';
import type { Category } from '../../wardrobe/types';

/** Whatever lies over the base covers it, so nobody sees which T-shirt it is. */
export const coversBase = (category: Category): boolean => CATEGORY_INFO[category].slot === 'mid';

/**
 * The garments that make two outfits look different: not socks, headwear or a bag, and not a covered base.
 * An id without a known category stays in.
 */
export function lookIds(ids: readonly string[], categoryOf: (id: string) => Category | undefined): string[] {
  const covered = ids.some((id) => {
    const category = categoryOf(id);
    return category !== undefined && coversBase(category);
  });
  return ids.filter((id) => {
    const category = categoryOf(id);
    if (category === undefined) return true;
    const { slot } = CATEGORY_INFO[category];
    return slot !== 'socks' && slot !== 'head' && slot !== 'bag' && !(slot === 'base' && covered);
  });
}

/**
 * The same for the same garments, in whatever order. Two outfits are the same only when every garment
 * is, the beanie included. Leaves `ids` as they are.
 */
export const idsKey = (ids: readonly string[]): string => [...ids].sort().join(' ');

export const lookKey = (ids: readonly string[], categoryOf: (id: string) => Category | undefined): string =>
  idsKey(lookIds(ids, categoryOf));
