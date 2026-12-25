import { styleOf, whyOf, type TasteModel } from '../../taste/model';
import type { Learned } from '../../ratings/types';
import { CATEGORY_INFO } from '../../wardrobe/categories';
import type { Garment, Occasion } from '../../wardrobe/types';
import type { DayWeather } from '../../weather/types';

import { idsKey as keyOf, suggest } from '../engine';
import { coversBase } from '../engine/look';
import type { DayOutfit, OutfitHistory, OutfitPlan, SuggestProblem } from '../types';

/**
 * Planning a day without knowing where outfits are kept, so that the phone and the web plan alike.
 * Nothing here may import the phone's database or React Native.
 */

/** The weather that today's outfits were made for. */
export type Basis = {
  date: string;
  feelsDay: number;
  wet: boolean;
  tooLight: boolean;
  /** In clo, as learned from ratings: the target was `targetClo(feelsDay, warmthOffset)`. */
  warmthOffset: number;
};

/** Different enough that other clothes make sense. */
export const weatherChanged = (basis: Basis, weather: DayWeather): boolean =>
  basis.date === weather.date && (Math.abs(basis.feelsDay - weather.feelsDay) >= 5 || basis.wet !== weather.wet);

/** YYYY-MM-DD on this device's calendar. */
function localDate(time: number): string {
  const day = new Date(time);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
}

export type PlanRequest = {
  date: string;
  /** All of them, whatever their status. */
  garments: Garment[];
  weather: DayWeather | null;
  count: number;
  /**
   * fill: keep today's outfits and only add what is missing.
   * others: a new set instead of this one, for "Show others". What was not offered yet comes first.
   * restart: make new ones, because the weather is different now.
   */
  mode: 'fill' | 'others' | 'restart';
  /** Locked in: every outfit shown wears these. Ones that are away now do not count. */
  locked?: readonly string[];
  /** Today's occasion. Outfits shown wear only clothes tagged with it, or locked in. None is All. */
  occasion?: Occasion | null;
};

export type DayPlan = {
  date: string;
  chosen: DayOutfit | null;
  /** The ones that can be worn now, never more than asked for. */
  outfits: DayOutfit[];
  /** Why there are no more. Only known when more were needed. */
  problem: SuggestProblem | null;
  /** The ones that are new just now, in order. */
  addedIds: string[];
  /** Also has the `warmthOffset` that was used last. */
  basis: Basis | null;
  history: OutfitHistory;
  /** Per outfit id, what the taste model sees in it: "you tend to like navy with beige". */
  why: Record<string, string>;
};

const idsOf = ({ items }: Pick<DayOutfit, 'items'>) => items.map(({ garmentId }) => garmentId);

/** Each combination once, in the order in which they were last offered. */
function byLastOffer(offers: string[][]): string[][] {
  const last = new Map<string, string[]>();
  for (const ids of offers) {
    last.delete(keyOf(ids));
    last.set(keyOf(ids), ids);
  }
  return [...last.values()];
}

/**
 * Where a plan comes from and goes: the phone's database, or the cloud for the web. The phone's is in
 * ./planDay.ts.
 */
export type PlanStore = {
  getDayOutfits: (date: string) => Promise<DayOutfit[]>;
  getOffered: (date: string) => Promise<string[][]>;
  getHistory: (beforeDate: string) => Promise<OutfitHistory>;
  saveDayOutfits: (date: string, plans: OutfitPlan[], mode: 'replace' | 'append') => Promise<DayOutfit[]>;
  readBasis: (date: string) => Basis | null;
  writeBasis: (basis: Basis) => Basis;
  loadLearned: () => Promise<Learned>;
  loadTasteModel: () => Promise<TasteModel>;
};

/** Reads today's outfits and adds what is missing. Outfits already shown stay as they are. */
export async function planWith(store: PlanStore, request: PlanRequest): Promise<DayPlan> {
  const taste = await store.loadTasteModel();
  const plan = await makePlan(store, request, taste);
  const all = new Map(request.garments.map((garment) => [garment.id, garment]));
  const why: Record<string, string> = {};
  for (const outfit of plan.chosen ? [plan.chosen, ...plan.outfits] : plan.outfits) {
    const line = whyOf(taste, idsOf(outfit).flatMap((id) => all.get(id) ?? []));
    if (line) why[outfit.id] = line;
  }
  return { ...plan, why };
}

async function makePlan(
  { getDayOutfits, getOffered, getHistory, saveDayOutfits, readBasis, writeBasis, loadLearned }: PlanStore,
  { date, garments, weather, count, mode, locked = [], occasion = null }: PlanRequest,
  taste: TasteModel,
): Promise<Omit<DayPlan, 'why'>> {
  const available = garments.filter(({ status }) => status === 'available');
  const ready = new Set(available.map(({ id }) => id));
  const stored = await getDayOutfits(date);
  const past = await getHistory(date);
  const rejected = new Set(past.rejected.map(({ garmentIds }) => keyOf(garmentIds)));
  // Outfits made before a lock stay stored, and come back once it is gone.
  const mustWear = locked.filter((id) => ready.has(id));
  // Outfits made for another occasion stay stored too, and come back with it.
  const tagged = new Set(
    available.filter((garment) => occasion === null || garment.occasions.includes(occasion)).map(({ id }) => id),
  );
  const canWear = (ids: string[]) =>
    ids.every((id) => ready.has(id) && (tagged.has(id) || mustWear.includes(id))) &&
    !rejected.has(keyOf(ids)) && mustWear.every((id) => ids.includes(id));
  const visible = (day: DayOutfit[]) => day.filter((outfit) => canWear(idsOf(outfit)));
  const clean = withoutUnseen(garments);
  const history: OutfitHistory = {
    worn: past.worn.map(clean), passed: past.passed.map(clean), rejected: past.rejected,
  };
  const plan: Omit<DayPlan, 'why'> = {
    date, chosen: stored.find(({ outcome }) => outcome === 'chosen') ?? null, outfits: visible(stored).slice(0, count),
    problem: null, addedIds: [], basis: readBasis(date), history,
  };
  const wanted = mode === 'fill' ? count - plan.outfits.length : count;
  // The weather may still be that of yesterday, just after midnight.
  if (plan.chosen || weather?.date !== date || wanted <= 0) return plan;

  const learned = await loadLearned();
  // Once everything had its turn, what was offered longest ago comes first again.
  const offered = mode === 'restart' ? [] : byLastOffer(await getOffered(date)).filter(canWear);
  const current = mode === 'fill' ? stored.map(idsOf) : [];
  const picked: OutfitPlan[] = [];
  let problem: SuggestProblem | null = null;
  let tooLight = false;
  for (let again = 0; ; again += Math.max(wanted, again)) {
    const result = suggest({
      garments: available, weather, history, count: wanted - picked.length, ...learned, locked: mustWear, occasion, style: styleOf(taste),
      added: available.filter(({ createdAt }) => localDate(createdAt) === date).map(({ id }) => id),
      exclude: [...offered.slice(again), ...current, ...picked.map(idsOf)],
    });
    picked.push(...result.outfits);
    problem = result.problem;
    tooLight ||= result.tooLight;
    if (picked.length >= wanted || again >= offered.length) break;
  }
  const keyOfSet = (sets: string[][]) => sets.map(keyOf).sort().join();
  const isSame = mode === 'others' && keyOfSet(picked.map(idsOf)) === keyOfSet(plan.outfits.map(idsOf));
  // After a restart the old outfits go, even when nothing takes their place.
  if (isSame || (picked.length === 0 && mode !== 'restart')) return { ...plan, problem };
  const day = await saveDayOutfits(date, picked, mode === 'fill' ? 'append' : 'replace');
  const before = new Set(stored.map(({ id }) => id));
  return {
    ...plan,
    outfits: visible(day).slice(0, count),
    problem,
    addedIds: day.filter(({ id }) => !before.has(id)).map(({ id }) => id),
    // Outfits added later do not make the earlier ones fit other weather.
    basis: writeBasis({
      ...(mode !== 'fill' || plan.outfits.length === 0 || plan.basis === null
        ? { date, feelsDay: weather.feelsDay, wet: weather.wet, tooLight }
        : plan.basis),
      warmthOffset: learned.warmthOffset,
    }),
  };
}

/**
 * The engine compares looks, and only knows garments that are available. So this leaves out what
 * nobody sees and is away now: socks, headwear, bags, and a T-shirt that was covered.
 */
function withoutUnseen(garments: Garment[]) {
  const all = new Map(garments.map((garment) => [garment.id, garment]));
  return (entry: OutfitHistory['worn'][number]) => {
    const covered = entry.garmentIds.some((id) => coversBase(all.get(id)?.category ?? 'tshirt'));
    const garmentIds = entry.garmentIds.filter((id) => {
      const garment = all.get(id);
      if (!garment || garment.status === 'available') return true;
      const { slot } = CATEGORY_INFO[garment.category];
      return slot !== 'socks' && slot !== 'head' && slot !== 'bag' && !(slot === 'base' && covered);
    });
    return { ...entry, garmentIds };
  };
}
