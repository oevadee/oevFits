import { emptyCounts } from '@oevfits/core/wardrobe/storage/rows';
import type { Category, Garment } from '@oevfits/core/wardrobe/types';
import { useMemo } from 'react';

import { useLive } from '@/db/useLive';

import type { GarmentFilter } from './filter';
import { countGarments, getGarment, listGarments, subscribe } from './store';

const NO_GARMENTS: Garment[] = [];
const NO_COUNTS = emptyCounts();
const loadGarments = (key: string) => listGarments(JSON.parse(key) as GarmentFilter);
const loadCounts = (key: string) => countGarments(JSON.parse(key) as GarmentFilter);

/** Newest first. The filter may be a new object on every render. */
export function useGarments(
  filter: GarmentFilter = {},
): { garments: Garment[]; loading: boolean; error: string | null; retry: () => void } {
  const { category, seasons, statuses, search, occasion } = filter;
  const key = JSON.stringify({ category, seasons, statuses, search, occasion });
  const { data, loading, error, retry } = useLive(subscribe, loadGarments, key, NO_GARMENTS);
  return { garments: data, loading, error, retry };
}

/** `garment` is null while loading and when there is no such garment. */
export function useGarment(
  id: string,
): { garment: Garment | null; loading: boolean; error: string | null; retry: () => void } {
  const { data, current, loading, error, retry } = useLive<Garment | null>(subscribe, getGarment, id, null);
  return { garment: current ? data : null, loading, error, retry };
}

type CountFilter = Pick<GarmentFilter, 'seasons' | 'statuses' | 'search' | 'occasion'>;

/**
 * Garments per category and in all, with the same filter rules and defaults as `useGarments`, without
 * loading the garments. Every category is present; all are 0 until the first load.
 */
export function useGarmentCounts(
  filter: CountFilter = {},
): { counts: Record<Category, number>; total: number; loading: boolean; error: string | null; retry: () => void } {
  const { seasons, statuses, search, occasion } = filter;
  const key = JSON.stringify({ seasons, statuses, search, occasion });
  const { data, loading, error, retry } = useLive(subscribe, loadCounts, key, NO_COUNTS);
  const total = useMemo(() => Object.values(data).reduce((sum, count) => sum + count, 0), [data]);
  return { counts: data, total, loading, error, retry };
}

/** Just the counts of `useGarmentCounts`. */
export function useCategoryCounts(filter: CountFilter = {}): Record<Category, number> {
  return useGarmentCounts(filter).counts;
}
