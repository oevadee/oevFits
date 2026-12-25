import { learn, NOTHING_LEARNED } from '@oevfits/core/ratings/learn/learn';
import type { Learned } from '@oevfits/core/ratings/types';
import { ANY_STATUS } from '@oevfits/core/wardrobe/types';

import { cachedUntilChange } from '@/db/changes';
import { subscribeOutfits } from '@/outfits/storage';
import { listRatedDays, subscribeRatings } from '@/ratings/storage';
import { listGarments, subscribe as subscribeWardrobe } from '@/wardrobe/storage';


/**
 * Learns from every rating, again after every rating, wear or garment change. Never throws: without
 * it, outfits are still worth making.
 */
export const loadLearned: () => Promise<Learned> = cachedUntilChange(
  [subscribeOutfits, subscribeRatings, subscribeWardrobe],
  async () => {
    const days = await listRatedDays();
    return { days, garments: days.length === 0 ? [] : await listGarments({ statuses: ANY_STATUS }) };
  },
  ({ days, garments }) => learn(days, garments),
  (error) => {
    console.warn('Could not learn from the ratings', error);
    return NOTHING_LEARNED;
  },
);
