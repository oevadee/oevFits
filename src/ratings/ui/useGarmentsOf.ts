import { useMemo } from 'react';

import { useGarments } from '@/wardrobe/storage';
import { STATUSES, type Garment } from '@/wardrobe/types';

import type { WornDay } from '../types';

const EVERY_STATUS = [...STATUSES];

/** The clothes of worn days, as they are now. Each day keeps its array until a garment changes. */
export function useGarmentsOf(): { garmentsOf: (day: WornDay) => Garment[]; loading: boolean } {
  const { garments, loading } = useGarments({ statuses: EVERY_STATUS });
  const garmentsOf = useMemo(() => {
    const byId = new Map(garments.map((garment) => [garment.id, garment]));
    const known = new WeakMap<WornDay['outfit'], Garment[]>();
    return ({ outfit }: WornDay) => {
      const found = known.get(outfit) ?? outfit.items.flatMap(({ garmentId }) => byId.get(garmentId) ?? []);
      known.set(outfit, found);
      return found;
    };
  }, [garments]);
  return { garmentsOf, loading };
}
