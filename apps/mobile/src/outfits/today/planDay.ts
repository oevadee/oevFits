import { planWith, type DayPlan, type PlanRequest, type PlanStore } from '@oevfits/core/outfits/today/plan';

import { getDayOutfits, getHistory, getOffered, saveDayOutfits } from '@/outfits/storage';
import { loadLearned } from '@/ratings/learn';
import { loadTasteModel } from '@/taste/load';

import { readBasis, writeBasis } from './basis';

export type { DayPlan, PlanRequest } from '@oevfits/core/outfits/today/plan';

const PHONE: PlanStore = {
  getDayOutfits, getOffered, getHistory: (date) => getHistory(date), saveDayOutfits, readBasis, writeBasis, loadLearned, loadTasteModel,
};

/** Reads today's outfits and adds what is missing. Outfits already shown stay as they are. */
export const planDay = (request: PlanRequest): Promise<DayPlan> => planWith(PHONE, request);
