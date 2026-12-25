import type { WornDay } from '@oevfits/core/ratings/types';
import { ANY_STATUS, type Garment } from '@oevfits/core/wardrobe/types';
import { useMemo } from 'react';

import { useGarments } from '@/wardrobe/storage';


type GarmentsOf = {
  garmentsOf: (day: WornDay) => Garment[];
  /** Only when 'ready' does a missing garment mean that it was deleted. */
  status: 'loading' | 'failed' | 'ready';
  retry: () => void;
};

/** The clothes of worn days, as they are now. Each day keeps its array until a garment changes. */
export function useGarmentsOf(): GarmentsOf {
  const { garments, loading, error, retry } = useGarments({ statuses: ANY_STATUS });
  // eslint-disable-next-line react-hooks/immutability -- `known` only remembers what was made.
  const garmentsOf = useMemo(() => {
    const byId = new Map(garments.map((garment) => [garment.id, garment]));
    const known = new WeakMap<WornDay['outfit'], Garment[]>();
    return ({ outfit }: WornDay) => {
      const found = known.get(outfit) ?? outfit.items.flatMap(({ garmentId }) => byId.get(garmentId) ?? []);
      known.set(outfit, found);
      return found;
    };
  }, [garments]);
  // A refresh may fail or still run while the clothes from before are there.
  const status = garments.length > 0 ? 'ready' : error !== null ? 'failed' : loading ? 'loading' : 'ready';
  return { garmentsOf, status, retry };
}
