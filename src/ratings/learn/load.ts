import { listRatedDays } from '@/ratings/storage';
import { listGarments } from '@/wardrobe/storage';
import { ANY_STATUS } from '@/wardrobe/types';

import type { Learned } from '../types';
import { learn, NOTHING_LEARNED } from './learn';

/** Learns from every rating. Never throws: without it, outfits are still worth making. */
export async function loadLearned(): Promise<Learned> {
  try {
    const days = await listRatedDays();
    if (days.length === 0) return NOTHING_LEARNED;
    return learn(days, await listGarments({ statuses: ANY_STATUS }));
  } catch (error) {
    console.warn('Could not learn from the ratings', error);
    return NOTHING_LEARNED;
  }
}
