import { useMemo } from 'react';

import { useGarments } from '@/wardrobe/storage';
import { STATUSES, type Category } from '@/wardrobe/types';

import { enabledCategories, useChosenCategories } from './categories';

const ANY_STATUS = [...STATUSES];

/** How many garments each category holds, archived ones too. */
export function useOwnedCounts(): ReadonlyMap<Category, number> {
  const { garments } = useGarments({ statuses: ANY_STATUS });
  return useMemo(() => {
    const counts = new Map<Category, number>();
    for (const { category } of garments) counts.set(category, (counts.get(category) ?? 0) + 1);
    return counts;
  }, [garments]);
}

/** The categories switched on for this account, in the wardrobe's order. */
export function useEnabledCategories(): Category[] {
  const chosen = useChosenCategories();
  const owned = useOwnedCounts();
  return useMemo(() => enabledCategories(chosen, owned.keys()), [chosen, owned]);
}
