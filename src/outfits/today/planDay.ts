import { getDayOutfits, getHistory, saveDayOutfits } from '@/outfits/storage';
import { loadLearned } from '@/ratings/learn';
import { CATEGORY_INFO } from '@/wardrobe/categories';
import type { Garment } from '@/wardrobe/types';
import { calendarDate } from '@/weather/date';
import type { DayWeather } from '@/weather/types';

import { lookKey, suggest } from '../engine';
import { coversBase } from '../engine/look';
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
  /** The ones that were added just now, in order. */
  addedIds: string[];
  /** Also has the `warmthOffset` that was used last. */
  basis: Basis | null;
  history: OutfitHistory;
};

const idsOf = ({ items }: Pick<DayOutfit, 'items'>) => items.map(({ garmentId }) => garmentId);

/** Reads today's outfits and adds what is missing. Outfits already shown stay as they are. */
export async function planDay({ date, garments, weather, count, mode }: PlanRequest): Promise<DayPlan> {
  const available = garments.filter(({ status }) => status === 'available');
  const ready = new Set(available.map(({ id }) => id));
  const categories = new Map(garments.map(({ id, category }) => [id, category]));
  const keyOf = (ids: string[]) => lookKey(ids, (id) => categories.get(id));

  const stored = await getDayOutfits(date);
  const past = await getHistory(date);
  const rejected = new Set(past.rejected.map(({ garmentIds }) => keyOf(garmentIds)));
  // "Not for me" also takes away the same look with another T-shirt underneath.
  const visible = (day: DayOutfit[]) =>
    day.filter((outfit) => idsOf(outfit).every((id) => ready.has(id)) && !rejected.has(keyOf(idsOf(outfit))));
  const clean = withoutUnseen(garments);
  const history: OutfitHistory = {
    worn: past.worn.map(clean), passed: past.passed.map(clean), rejected: past.rejected.map(clean),
  };
  const plan: DayPlan = {
    date, chosen: stored.find(({ outcome }) => outcome === 'chosen') ?? null, outfits: visible(stored),
    problem: null, addedIds: [], basis: readBasis(date), history,
  };
  const wanted = mode === 'fill' ? count - plan.outfits.length : count;
  // The weather may still be that of yesterday, just after midnight.
  if (plan.chosen || weather?.date !== date || wanted <= 0) return plan;

  const learned = await loadLearned();
  const { outfits, problem, tooLight } = suggest({
    garments: available, weather, history, count: wanted, ...learned,
    added: available.filter(({ createdAt }) => calendarDate(new Date(createdAt)) === date).map(({ id }) => id),
    exclude: mode === 'restart' ? [] : stored.map((outfit) => clean({ date, garmentIds: idsOf(outfit) }).garmentIds),
  });
  // After a restart the old outfits go, even when nothing takes their place.
  if (outfits.length === 0 && mode !== 'restart') return { ...plan, problem };
  const day = await saveDayOutfits(date, outfits, mode === 'restart' ? 'replace' : 'append');
  const before = new Set(stored.map(({ id }) => id));
  return {
    ...plan,
    outfits: visible(day),
    problem,
    addedIds: day.filter(({ id }) => !before.has(id)).map(({ id }) => id),
    // Outfits added later do not make the earlier ones fit other weather.
    basis: writeBasis({
      ...(mode === 'restart' || plan.outfits.length === 0 || plan.basis === null
        ? { date, feelsDay: weather.feelsDay, wet: weather.wet, tooLight }
        : plan.basis),
      warmthOffset: learned.warmthOffset,
    }),
  };
}

/**
 * The engine compares looks, and only knows garments that are available. So this leaves out what
 * nobody sees and is away now: socks, headwear, and a T-shirt that was covered.
 */
function withoutUnseen(garments: Garment[]) {
  const all = new Map(garments.map((garment) => [garment.id, garment]));
  return (entry: OutfitHistory['worn'][number]) => {
    const covered = entry.garmentIds.some((id) => coversBase(all.get(id)?.category ?? 'tshirt'));
    const garmentIds = entry.garmentIds.filter((id) => {
      const garment = all.get(id);
      if (!garment || garment.status === 'available') return true;
      const { slot } = CATEGORY_INFO[garment.category];
      return slot !== 'socks' && slot !== 'head' && !(slot === 'base' && covered);
    });
    return { ...entry, garmentIds };
  };
}
