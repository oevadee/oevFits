import { targetClo, totalClo } from '@/outfits/engine';
import { toneOf } from '@/outfits/engine/colour';
import { coversBase } from '@/outfits/engine/look';
import { UNKNOWN_TASTE } from '@/outfits/engine/score';
import type { OutfitItem } from '@/outfits/types';
import type { Garment } from '@/wardrobe/types';

import { pairKey, type Learned, type Rating, type RatingInput } from '../types';
import type { RatedDay } from '../storage/store';

/** How many ratings it takes before they count as much as what was expected beforehand. */
const PRIOR_WEIGHT = 3;
const HALF_LIFE_DAYS = 180;
/** A T-shirt under a hoodie has little to do with how the outfit was liked. */
const HIDDEN_WEIGHT = 0.5;
const MIN_PAIR_DAYS = 2;

const WARMTH_STEP = 0.05;
const MAX_WARMTH_STEPS = 8;
/** Further from the target than this, anyone would be cold or hot. */
const TELLING_CLO = 0.3;

export const NOTHING_LEARNED: Learned = Object.freeze({ taste: {}, pairs: {}, warmthOffset: 0 });

/** 0..1. */
export const ratingValue = ({ look, feel, comfort }: Pick<RatingInput, 'look' | 'feel' | 'comfort'>): number =>
  (0.5 * look + 0.3 * feel + 0.2 * comfort - 1) / 4;

/** A weighted sum of rating values. */
type Evidence = { sum: number; weight: number; days: number };

function addTo(map: Map<string, Evidence>, key: string, value: number, weight: number): void {
  const { sum, weight: total, days } = map.get(key) ?? NONE;
  map.set(key, { sum: sum + value * weight, weight: total + weight, days: days + 1 });
}
const NONE: Evidence = { sum: 0, weight: 0, days: 0 };

/** The mean, pulled towards `prior` while there is little evidence. */
const shrink = (prior: number, { sum, weight }: Evidence): number =>
  (PRIOR_WEIGHT * prior + sum) / (PRIOR_WEIGHT + weight);

const byDate = (a: RatedDay, b: RatedDay): number =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : a.rating.createdAt - b.rating.createdAt;

const dayOf = (date: string): number => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/**
 * What ratings say about the owner. `garments` are all that exist, whatever their status.
 *
 * Once anything is rated, every garment gets a value: those never rated get what is expected of
 * their kind. Leaving them at the default would make someone who rates generously never see them.
 */
export function learn(days: readonly RatedDay[], garments: readonly Garment[]): Learned {
  const sorted = [...days].sort(byDate);
  const last = sorted.at(-1);
  if (!last) return NOTHING_LEARNED;

  const known = new Map(garments.map((garment) => [garment.id, garment]));
  const kinds = new Map(garments.map((garment) => [garment.id, kindOf(garment)]));
  const all = new Map<string, Evidence>();
  const perKind = new Map<string, Evidence>();
  const perGarment = new Map<string, Evidence>();
  const perPair = new Map<string, Evidence>();

  for (const day of sorted) {
    const value = ratingValue(day.rating);
    // Age counts from the newest rating, so a break from rating does not erase what is known.
    const weight = 0.5 ** ((dayOf(last.date) - dayOf(day.date)) / HALF_LIFE_DAYS);
    addTo(all, '', value, weight);
    const { visible, hidden } = split(day, known);
    for (const [ids, share] of [[visible, 1], [hidden, HIDDEN_WEIGHT]] as const) {
      for (const id of ids) {
        addTo(perGarment, id, value, weight * share);
        addTo(perKind, kinds.get(id) ?? '', value, weight * share);
      }
    }
    visible.forEach((a, i) => visible.slice(i + 1).forEach((b) => addTo(perPair, pairKey(a, b), value, weight)));
  }

  const overall = shrink(UNKNOWN_TASTE, all.get('') ?? NONE);
  const taste: Record<string, number> = {};
  for (const { id } of garments) {
    const own = perGarment.get(id) ?? NONE;
    const kind = perKind.get(kinds.get(id) ?? '') ?? NONE;
    // Without its own ratings, or they would count twice.
    const others = { ...kind, sum: kind.sum - own.sum, weight: Math.max(0, kind.weight - own.weight) };
    taste[id] = shrink(shrink(overall, others), own);
  }
  const pairs: Record<string, number> = {};
  for (const [key, evidence] of perPair) {
    if (evidence.days < MIN_PAIR_DAYS) continue;
    const [a = '', b = ''] = key.split('|');
    pairs[key] = shrink(((taste[a] ?? overall) + (taste[b] ?? overall)) / 2, evidence);
  }
  return { taste, pairs, warmthOffset: learnWarmth(sorted, known) };
}

/** The garments that still exist, by whether they could be seen. */
function split({ outfit, complete }: RatedDay, known: ReadonlyMap<string, Garment>) {
  const worn = outfit.items.filter(({ garmentId }) => known.has(garmentId));
  const category = ({ garmentId }: OutfitItem) => known.get(garmentId)?.category ?? 'tshirt';
  // When a garment has been deleted since, it may have been the layer over the T-shirt.
  const covered = !complete || worn.length < outfit.items.length || worn.some((item) => coversBase(category(item)));
  const isHidden = ({ slot }: OutfitItem) => slot === 'base' && covered;
  return {
    visible: worn.filter((item) => !isHidden(item)).map(({ garmentId }) => garmentId),
    hidden: worn.filter(isHidden).map(({ garmentId }) => garmentId),
  };
}

/** Category and colour family. Black, grey and white are families of their own. */
function kindOf({ category, colors }: Garment): string {
  const { hue, lightness } = toneOf(colors);
  if (lightness === null) return `${category} unknown`;
  if (hue === null) return `${category} ${lightness < 0.4 ? 'black' : lightness > 0.85 ? 'white' : 'grey'}`;
  return `${category} ${HUES.find(({ below }) => hue < below)?.family ?? 'pink'}`;
}

/** Upper ends of hue in OKLCH. What is left is pink, on both sides of 0. */
const HUES = [
  { below: 15, family: 'pink' }, { below: 45, family: 'red' }, { below: 80, family: 'orange' },
  { below: 115, family: 'yellow' }, { below: 170, family: 'green' }, { below: 220, family: 'teal' },
  { below: 285, family: 'blue' }, { below: 330, family: 'purple' },
] as const;

/**
 * Cold or hot only says something about the person when the outfit suited the day. Nobody is warm
 * in a hoodie at 0 degrees, and that must not teach the app that its owner feels cold easily.
 */
function learnWarmth(sorted: readonly RatedDay[], known: ReadonlyMap<string, Garment>): number {
  // Whole steps, so that adding and taking away never leaves a tiny rest.
  let steps = 0;
  for (const { outfit, weather, rating, complete } of sorted) {
    const worn = outfit.items.flatMap(({ garmentId }) => known.get(garmentId) ?? []);
    if (!weather || !complete || worn.length === 0 || worn.length < outfit.items.length) continue;
    // Against what suits this person, as far as it was known by then.
    const gap = totalClo(worn) - targetClo(weather.feelsDay, steps * WARMTH_STEP);
    const change = direction(rating, gap);
    steps = Math.min(MAX_WARMTH_STEPS, Math.max(-MAX_WARMTH_STEPS, steps + change));
  }
  return steps / Math.round(1 / WARMTH_STEP);
}

function direction({ warmth }: Rating, gap: number): -1 | 0 | 1 {
  if (warmth === 'cold') return gap < -TELLING_CLO - 1e-9 ? 0 : 1;
  if (warmth === 'hot') return gap > TELLING_CLO + 1e-9 ? 0 : -1;
  return 0;
}
