import { emptyCounts } from '@oevfits/core/wardrobe/storage/rows';
import type { Garment, GarmentDetails } from '@oevfits/core/wardrobe/types';
import { useSyncExternalStore } from 'react';

import { createMatcher, DEFAULT_STATUSES, type GarmentFilter } from '../../storage/filter';

// An in-memory wardrobe with the same hooks as the real storage.
let garments: Garment[] = [];
const listeners = new Set<() => void>();
let failing = false;
/** Until this is off and somebody tries again, nothing can be read. */
export function setFailing(next: boolean) {
  failing = next;
}
let failed = false;

export function setGarments(next: Garment[]) {
  garments = next;
  failed = failing;
  listeners.forEach((listener) => listener());
}

const retry = () => setGarments([...garments]);

function useAll() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => garments,
  );
}

export const resolveUri = (path: string) => `file:///documents/${path}`;

export function useGarments(filter: GarmentFilter = {}) {
  const statuses = filter.statuses?.length ? filter.statuses : DEFAULT_STATUSES;
  const matching = useAll().filter(
    (item) =>
      statuses.includes(item.status) &&
      (!filter.category || item.category === filter.category) &&
      createMatcher(filter)(item),
  );
  return { garments: failed ? [] : matching, loading: false, error: failed ? 'disk' : null, retry };
}

export function useGarmentCounts(filter: GarmentFilter = {}) {
  const { garments: matching } = useGarments(filter);
  const counts = emptyCounts();
  for (const item of matching) counts[item.category] += 1;
  return { counts, total: matching.length, loading: false, error: failed ? 'disk' : null, retry };
}

export function useCategoryCounts(filter: GarmentFilter = {}) {
  return useGarmentCounts(filter).counts;
}

export async function updateGarment(id: string, patch: Partial<GarmentDetails>) {
  setGarments(garments.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  return true;
}

export async function deleteGarment(id: string) {
  setGarments(garments.filter((item) => item.id !== id));
}
