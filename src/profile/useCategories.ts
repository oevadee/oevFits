import { useMemo } from 'react';

import { useCategoryCounts } from '@/wardrobe/storage';
import { ANY_STATUS, CATEGORIES, type Category } from '@/wardrobe/types';

import { enabledCategories, useChosenCategories } from './categories';

/** How many garments each category holds, archived ones too. Only categories with clothes are present. */
export function useOwnedCounts(): ReadonlyMap<Category, number> {
  const counts = useCategoryCounts({ statuses: ANY_STATUS });
  return useMemo(
    () => new Map(CATEGORIES.filter((category) => counts[category] > 0).map((category) => [category, counts[category]])),
    [counts],
  );
}

/** The categories switched on for this account, in the wardrobe's order. */
export function useEnabledCategories(): Category[] {
  const chosen = useChosenCategories();
  const owned = useOwnedCounts();
  return useMemo(() => enabledCategories(chosen, owned.keys()), [chosen, owned]);
}
