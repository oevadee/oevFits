import { useLive } from '@/db/useLive';

import type { Category, Garment } from '../types';
import type { GarmentFilter } from './filter';
import { emptyCounts } from './rows';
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
): { garment: Garment | null; loading: boolean; error: string | null } {
  const { data, current, loading, error } = useLive<Garment | null>(subscribe, getGarment, id, null);
  return { garment: current ? data : null, loading, error };
}

/**
 * Garments per category, with the same filter rules and defaults as `useGarments`.
 * Every category is present; all are 0 until the first load.
 */
export function useCategoryCounts(
  filter: Pick<GarmentFilter, 'seasons' | 'statuses' | 'search' | 'occasion'> = {},
): Record<Category, number> {
  const { seasons, statuses, search, occasion } = filter;
  const key = JSON.stringify({ seasons, statuses, search, occasion });
  return useLive(subscribe, loadCounts, key, NO_COUNTS).data;
}
