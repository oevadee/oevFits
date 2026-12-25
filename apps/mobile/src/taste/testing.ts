/** Test helpers only. Never import this from app code. */
import type { History } from '@oevfits/core/taste/examples';
import { EMPTY_MODEL } from '@oevfits/core/taste/model';

/** Stands in for '@/taste/load': no history, nothing learned. */
export const load = {
  loadHistory: async (): Promise<History> => ({ offers: [], ratings: new Map(), garments: new Map() }),
  loadTasteModel: async () => EMPTY_MODEL,
};
