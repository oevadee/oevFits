import { useCallback, useEffect, useState } from 'react';

import type { Category, Garment } from '../types';
import type { GarmentFilter } from './filter';
import { emptyCounts } from './rows';
import { countGarments, getGarment, listGarments, subscribe } from './store';

type Live<T> = { key: string; data: T; loading: boolean; error: string | null };

/**
 * Loads now, after every change, and when `key` changes. `load` must be a module-level function.
 * Until a new key has loaded, `data` still belongs to the previous one and `loading` is true.
 */
function useLive<T>(load: (key: string) => Promise<T>, key: string, initial: T) {
  const [state, setState] = useState<Live<T>>({ key, data: initial, loading: true, error: null });
  const [attempt, setAttempt] = useState(0);
  /** Reads again, for "Try again" after an error. */
  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    let latest = 0;
    const reload = async () => {
      const request = ++latest;
      try {
        const data = await load(key);
        // A newer load, or unmounting, makes this answer stale.
        if (request === latest) setState({ key, data, loading: false, error: null });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (request === latest) {
          setState((prev) => ({
            key,
            data: prev.key === key ? prev.data : initial,
            loading: false,
            error: message,
          }));
        }
      }
    };
    const unsubscribe = subscribe(reload);
    void reload();
    return () => {
      latest = -1;
      unsubscribe();
    };
  }, [load, key, initial, attempt]);

  const current = state.key === key;
  return {
    data: state.data,
    current,
    loading: state.loading || !current,
    error: current ? state.error : null,
    retry,
  };
}

const NO_GARMENTS: Garment[] = [];
const NO_COUNTS = emptyCounts();
const loadGarments = (key: string) => listGarments(JSON.parse(key) as GarmentFilter);
const loadCounts = (key: string) => countGarments(JSON.parse(key) as GarmentFilter);

/** Newest first. The filter may be a new object on every render. */
export function useGarments(
  filter: GarmentFilter = {},
): { garments: Garment[]; loading: boolean; error: string | null; retry: () => void } {
  const { category, seasons, statuses, search } = filter;
  const key = JSON.stringify({ category, seasons, statuses, search });
  const { data, loading, error, retry } = useLive(loadGarments, key, NO_GARMENTS);
  return { garments: data, loading, error, retry };
}

/** `garment` is null while loading and when there is no such garment. */
export function useGarment(
  id: string,
): { garment: Garment | null; loading: boolean; error: string | null } {
  const { data, current, loading, error } = useLive<Garment | null>(getGarment, id, null);
  return { garment: current ? data : null, loading, error };
}

/**
 * Garments per category, with the same filter rules and defaults as `useGarments`.
 * Every category is present; all are 0 until the first load.
 */
export function useCategoryCounts(
  filter: Pick<GarmentFilter, 'seasons' | 'statuses' | 'search'> = {},
): Record<Category, number> {
  const { seasons, statuses, search } = filter;
  const key = JSON.stringify({ seasons, statuses, search });
  return useLive(loadCounts, key, NO_COUNTS).data;
}
