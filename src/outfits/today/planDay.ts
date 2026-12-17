import { getDayOutfits, getHistory, saveDayOutfits } from '@/outfits/storage';
import type { Garment } from '@/wardrobe/types';
import type { DayWeather } from '@/weather/types';

import { isDetail, suggest } from '../engine';
import type { DayOutfit, OutfitHistory, SuggestProblem } from '../types';
import { readBasis, writeBasis, type Basis } from './basis';

export type PlanRequest = {
  date: string;
  /** All of them, whatever their status. */
  garments: Garment[];
  weather: DayWeather | null;
  count: number;
  /**
   * fill: keep today's outfits and only add what is missing.
   * more: add new ones, for "Show others".
   * restart: make new ones, because the weather is different now.
   */
  mode: 'fill' | 'more' | 'restart';
};

export type DayPlan = {
  date: string;
  chosen: DayOutfit | null;
  /** The ones that can be worn now. */
  outfits: DayOutfit[];
  /** Why there are no more. Only known when more were needed. */
  problem: SuggestProblem | null;
  /** How many were added just now. They are last in `outfits`. */
  added: number;
  basis: Basis | null;
  history: OutfitHistory;
};

const idsOf = ({ items }: Pick<DayOutfit, 'items'>) => items.map(({ garmentId }) => garmentId);

/** Reads today's outfits and adds what is missing. Outfits already shown stay as they are. */
export async function planDay({ date, garments, weather, count, mode }: PlanRequest): Promise<DayPlan> {
  const available = garments.filter(({ status }) => status === 'available');
  const ready = new Set(available.map(({ id }) => id));
  const visible = (day: DayOutfit[]) => day.filter((outfit) => idsOf(outfit).every((id) => ready.has(id)));

  const stored = await getDayOutfits(date);
  const history = withoutMissingDetails(await getHistory(date), garments);
  const plan: DayPlan = {
    date, chosen: stored.find(({ outcome }) => outcome === 'chosen') ?? null, outfits: visible(stored),
    problem: null, added: 0, basis: readBasis(date), history,
  };
  const wanted = mode === 'fill' ? count - plan.outfits.length : count;
  // The weather may still be that of yesterday, just after midnight.
  if (plan.chosen || weather?.date !== date || wanted <= 0) return plan;

  const { outfits, problem, tooLight } = suggest({
    garments: available, weather, history, count: wanted, warmthOffset: 0, taste: {},
    exclude: mode === 'restart' ? [] : stored.map(idsOf),
  });
  if (outfits.length === 0) return { ...plan, problem };
  const day = await saveDayOutfits(date, outfits, mode === 'restart' ? 'replace' : 'append');
  return { ...plan, outfits: visible(day), problem, added: outfits.length, basis: writeBasis(weather, tooLight) };
}

/** The engine compares outfits without socks and headwear, but cannot recognise those in the laundry. */
function withoutMissingDetails(history: OutfitHistory, garments: Garment[]): OutfitHistory {
  const details = new Set(garments.filter((g) => g.status !== 'available' && isDetail(g)).map(({ id }) => id));
  const clean = (entries: OutfitHistory['worn']) =>
    entries.map(({ date, garmentIds }) => ({ date, garmentIds: garmentIds.filter((id) => !details.has(id)) }));
  return { worn: clean(history.worn), passed: clean(history.passed), rejected: clean(history.rejected) };
}
