import { CATEGORY_INFO } from '@/wardrobe/categories';
import type { Slot } from '@/wardrobe/types';

import { OUTFIT_SLOTS, type OutfitPlan, type SuggestInput, type SuggestProblem, type SuggestResult } from '../types';
import { lookIds, lookKey } from './look';
import { daysBetween, headwearAllowed, inSeason, isDetail, isFreezing, layersFor, shortsAllowed } from './rules';
import { breakdownOf, toPiece, warmthScore, weighted, type Combo, type Piece } from './score';
import { isEnough, MAX_OVER, MAX_UNDER, NEAR_LIMIT, targetClo } from './warmth';

const WORN_REST_DAYS = 14;
const PASSED_REST_DAYS = 3;
/** With fewer fresh looks than this, recently worn ones may come back. */
const MIN_FRESH = 3;
/** Something new only goes first with at least this share of the best warmth score there is. */
const NEW_WARMTH_SHARE = 0.6;
/** Lighter than this below the target is under-dressed. */
const LIGHT_CLO = 0.25;
/** Taken off the score to rank, never off the score we report. */
const PASSED_PENALTY = 0.1;
const WORN_PENALTY = 1;
const NOT_RAINPROOF_PENALTY = 0.1;
/** Keeps clothes that were not offered yet from being cut in a large wardrobe. */
const NOVELTY_BONUS = 0.05;
/** Only call something rarely worn once there is a history to compare with. */
const RARE_MIN_HISTORY = 5;
const RARE_MIN_OWNED_DAYS = 14;

/** Kept per slot before combining. Every level of warmth always keeps its best garment. */
const POOL = { base: 10, mid: 8, outer: 6, bottom: 8, shoes: 6 } as const;
const BEAM = 400;
const EPSILON = 1e-9;

type Pools = Record<Slot, Piece[]>;
type Candidate = {
  combo: Combo;
  clo: number;
  /** What you see of it. Two candidates can share a look, with another T-shirt underneath. */
  look: string[];
  key: string;
  /** 0..1, with the headwear and socks it may get. */
  warmth: number;
  /** 0 suits the day, 1 clearly worse than the best there is, 2 under-dressed though others are not. */
  fit: 0 | 1 | 2;
  /** 0 not worn lately, 1 worn lately, 2 worn yesterday. */
  tier: 0 | 1 | 2;
  rank: number;
  overlap: number;
};
/** 2 added today and not offered yet, 1 only not offered yet, 0 offered today. All 0 for the first outfits of a day. */
type Novelty = (piece: Piece | null) => 0 | 1 | 2;
type Window = { low: number; high: number; tooLight: boolean };
type Layers = { mid: boolean; outer: boolean };
/** `needs`: the layers that every outfit has today. */
type Target = { clo: number; wet: boolean; needs: Layers };

/** Picks outfits for one day. Deterministic: the same input always gives the same outfits. */
export function suggest(input: SuggestInput): SuggestResult {
  const pools = collect(input);
  const needs = missing(pools);
  if (needs.length > 0) return { outfits: [], problem: { kind: 'missing', needs }, tooLight: false };
  const count = Math.max(0, Math.floor(input.count));

  const quick = run(input, pools, count, 1);
  // Large wardrobes are narrowed down first. Look further before saying there is nothing else.
  return finish(quick.narrowed && quick.outfits.length < count ? run(input, pools, count, 2) : quick, count);
}

function finish({ outfits, tooLight, possible, rejected }: ReturnType<typeof run>, count: number): SuggestResult {
  // Only a T-shirt that works without a layer would help when every layer is too much.
  const none: SuggestProblem = possible
    ? { kind: rejected ? 'rejected' : 'exhausted' }
    : { kind: 'missing', needs: ['base'] };
  const problem = outfits.length < count ? none : null;
  return { outfits, problem, tooLight };
}

/** Everything that may be worn on this day, per slot. */
function collect({ garments, weather, history, taste, pairs }: SuggestInput): Pools {
  const likedWith = indexPairs(pairs);
  const lastWorn = new Map<string, number>();
  for (const { date, garmentIds } of history.worn) {
    const days = daysBetween(date, weather.date);
    for (const id of garmentIds) lastWorn.set(id, Math.min(days, lastWorn.get(id) ?? Infinity));
  }
  const ownedSince = Date.parse(`${weather.date}T00:00:00Z`) - RARE_MIN_OWNED_DAYS * 86_400_000;

  const pools: Pools = { head: [], outer: [], mid: [], base: [], bottom: [], socks: [], shoes: [] };
  for (const garment of [...garments].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    if (garment.status !== 'available') continue;
    const { slot } = CATEGORY_INFO[garment.category];
    const fits = inSeason(garment, weather);
    // T-shirts out of season still work under a layer; `combineCores` takes care of that.
    if (!fits && slot !== 'base') continue;
    if (garment.category === 'shorts' && !shortsAllowed(weather)) continue;
    if (slot === 'head' && !headwearAllowed(garment, weather)) continue;
    const days = lastWorn.get(garment.id);
    pools[slot].push(
      toPiece(garment, {
        inSeason: fits,
        taste: taste[garment.id],
        pairs: likedWith.get(garment.id),
        daysSinceWorn: days ?? null,
        rare:
          slot !== 'shoes' && slot !== 'socks' && slot !== 'head' &&
          history.worn.length >= RARE_MIN_HISTORY && days === undefined && garment.createdAt < ownedSince,
      }),
    );
  }
  if (weather.wet && pools.shoes.some(isRainproof)) pools.shoes = pools.shoes.filter(isRainproof);
  if (pools.mid.length + pools.outer.length === 0) pools.base = pools.base.filter((piece) => piece.inSeason);
  return pools;
}

/** Per garment, how it is liked with others. */
function indexPairs(pairs: SuggestInput['pairs']): Map<string, Map<string, number>> {
  const index = new Map<string, Map<string, number>>();
  const add = (id: string, other: string, liking: number) => {
    const likings = index.get(id);
    if (likings) likings.set(other, liking);
    else index.set(id, new Map([[other, liking]]));
  };
  for (const [key, liking] of Object.entries(pairs)) {
    const [a, b] = key.split('|');
    if (!a || !b) continue;
    add(a, b, liking);
    add(b, a, liking);
  }
  return index;
}

const isRainproof = ({ garment }: Piece): boolean => garment.rainOk;

const missing = (pools: Pools) => (['base', 'bottom', 'shoes'] as const).filter((slot) => pools[slot].length === 0);

/** The most promising garments of a slot, with all levels of warmth and one rarely worn. */
function narrow(pieces: Piece[], limit: number, wet: boolean, novelty: Novelty): Piece[] {
  if (pieces.length <= limit) return pieces;
  const merit = (piece: Piece) =>
    piece.taste * 0.3 + piece.freshness * 0.1 - (piece.busy ? 0.02 : 0) + (wet && piece.garment.rainOk ? 0.1 : 0) +
    novelty(piece);
  const sorted = pieces.map((piece) => ({ piece, merit: merit(piece) })).sort((a, b) => b.merit - a.merit);
  const kept = new Set<Piece>();
  const levels = new Set<string>();
  for (const { piece } of sorted) {
    const level = `${piece.clo} ${piece.inSeason}`;
    if (levels.has(level)) continue;
    levels.add(level);
    kept.add(piece);
  }
  const rare = sorted.find(({ piece }) => piece.rare);
  if (rare) kept.add(rare.piece);
  for (const { piece } of sorted) {
    if (kept.size >= limit) break;
    kept.add(piece);
  }
  return pieces.filter((piece) => kept.has(piece));
}

function noveltyOf({ exclude, added = [] }: SuggestInput, offered: ReadonlySet<string>): Novelty {
  const isAdded = new Set(added);
  return (piece) => {
    if (exclude.length === 0 || !piece || offered.has(piece.garment.id)) return 0;
    return isAdded.has(piece.garment.id) ? 2 : 1;
  };
}

const newest = ({ base, mid, outer, bottom, shoes }: Combo, novelty: Novelty): number =>
  Math.max(novelty(base), novelty(mid), novelty(outer), novelty(bottom), novelty(shoes));

function run(input: SuggestInput, all: Pools, count: number, scale: number) {
  const { weather } = input;
  const cold = layersFor(weather);
  const needs = { mid: cold.mid && all.mid.length > 0, outer: cold.outer && all.outer.length > 0 };
  const target: Target = { clo: targetClo(weather.feelsDay, input.warmthOffset), wet: weather.wet, needs };
  const pools: Pools = { ...all };
  const novelty = noveltyOf(input, new Set(input.exclude.flat()));
  for (const slot of ['base', 'mid', 'outer', 'bottom', 'shoes'] as const) {
    pools[slot] = narrow(all[slot], POOL[slot] * scale, weather.wet, novelty);
  }
  const beam = BEAM * scale;
  const cores = combineCores(pools, needs);
  const extras = warmestExtras(pools);
  const window = findWindow(cores, pools.shoes, extras, target);
  if (!window) return { outfits: [], tooLight: false, narrowed: false, possible: false, rejected: false };
  const { candidates, cut, rejected } = rankCandidates(input, pools, cores, extras, window, target, beam, novelty);
  const chosen = select(candidates, count, input);
  const narrowed = cut || (['base', 'mid', 'outer', 'bottom', 'shoes'] as const).some(
    (slot) => pools[slot].length < all[slot].length,
  );
  const tooLight = window.tooLight || (isFreezing(weather) && !needs.mid);
  return { outfits: dress(chosen, pools, window, target), tooLight, narrowed, possible: true, rejected };
}

type Core = { combo: Combo; clo: number };

/** Everything but shoes, socks and headwear. */
function combineCores(pools: Pools, needs: Layers): Core[] {
  const cores: Core[] = [];
  for (const base of pools.base) {
    for (const mid of needs.mid ? pools.mid : [null, ...pools.mid]) {
      for (const outer of needs.outer ? pools.outer : [null, ...pools.outer]) {
        if (!base.inSeason && !mid && !outer) continue;
        const top = base.clo + (mid?.clo ?? 0) + (outer?.clo ?? 0);
        for (const bottom of pools.bottom) {
          cores.push({
            combo: { base, mid, outer, bottom, shoes: null, head: null, socks: null },
            clo: top + bottom.clo,
          });
        }
      }
    }
  }
  return cores;
}

const isShorts = ({ garment }: Piece): boolean => garment.category === 'shorts';
const warmest = (pieces: Piece[]): number => pieces.reduce((max, { clo }) => Math.max(max, clo), 0);

/** How much headwear and socks can add. */
function warmestExtras(pools: Pools): (bottom: Piece) => number {
  const head = warmest(pools.head);
  const socks = warmest(pools.socks);
  return (bottom) => head + (isShorts(bottom) ? socks : 0);
}

/** Whether the outfit would do without its mid or outer layer. A rain jacket has another reason. */
function hasNeedlessLayer({ mid, outer }: Combo, clo: number, target: Target): boolean {
  if (mid && !target.needs.mid && isEnough(clo - mid.clo, target.clo)) return true;
  return outer !== null && !target.needs.outer && !(target.wet && outer.garment.rainOk) && isEnough(clo - outer.clo, target.clo);
}

/** How warm outfits may be today, given what there is to wear. Null when every layer is too much. */
function findWindow(
  cores: Core[], shoes: Piece[], extras: (bottom: Piece) => number, target: Target,
): Window | null {
  const steps = [...new Set(shoes.map(({ clo }) => clo))];
  const warmestShoes = Math.max(...steps);
  let most = 0;
  for (const { combo, clo } of cores) most = Math.max(most, clo + warmestShoes + extras(combo.bottom));
  const low = target.clo - MAX_UNDER;
  if (most < low - EPSILON) return { low: most - NEAR_LIMIT, high: Infinity, tooLight: true };

  let lightest = Infinity;
  for (const { combo, clo } of cores) {
    const extra = extras(combo.bottom);
    for (const step of steps) {
      const total = clo + step;
      if (hasNeedlessLayer(combo, total, target)) continue;
      if (total >= low) lightest = Math.min(lightest, total);
      else if (total + extra >= low) lightest = Math.min(lightest, total + extra);
    }
  }
  if (lightest === Infinity) return null;
  const high = target.clo + MAX_OVER;
  return { low, high: lightest <= high ? high : lightest + NEAR_LIMIT, tooLight: false };
}

const within = (clo: number, { low, high }: Window): boolean => clo >= low - EPSILON && clo <= high + EPSILON;

function rankCandidates(
  { garments, weather, history, exclude, count }: SuggestInput,
  pools: Pools,
  cores: Core[],
  extras: (bottom: Piece) => number,
  window: Window,
  target: Target,
  beam: number,
  novelty: Novelty,
): { candidates: Candidate[]; cut: boolean; rejected: boolean } {
  const categories = new Map(garments.map(({ id, category }) => [id, category]));
  const categoryOf = (id: string) => categories.get(id);
  const keyOf = (ids: readonly string[]) => lookKey(ids, categoryOf);
  const never = new Set(history.rejected.map(({ garmentIds }) => keyOf(garmentIds)));
  const offered = new Set(exclude.map(keyOf));
  const details = new Set(garments.filter(isDetail).map(({ id }) => id));
  const offeredCores = new Set(exclude.map((ids) => ids.filter((id) => !details.has(id)).sort().join(' ')));
  let rejected = false;
  // On a day with a choice, the others were not turned down: only one can be worn.
  const chosenDays = new Set(history.worn.map(({ date }) => date));
  const passed = new Set(
    history.passed
      .filter(({ date }) => !chosenDays.has(date) && daysBetween(date, weather.date) <= PASSED_REST_DAYS)
      .map(({ garmentIds }) => keyOf(garmentIds)),
  );
  const worn = new Map<string, number>();
  for (const { date, garmentIds } of history.worn) {
    const days = daysBetween(date, weather.date);
    const key = keyOf(garmentIds);
    if (days < WORN_REST_DAYS) worn.set(key, Math.min(days, worn.get(key) ?? Infinity));
  }

  const lightShoes = Math.min(...pools.shoes.map(({ clo }) => clo));
  const warmShoes = warmest(pools.shoes);
  const usualShoes = (lightShoes + warmShoes) / 2;
  const wantsRainproof = weather.wet && pools.outer.some(isRainproof);

  const fitting = new Map<Piece, { core: Core; rank: number }[]>();
  let total = 0;
  for (const core of cores) {
    const { combo, clo } = core;
    if (clo + warmShoes + extras(combo.bottom) < window.low - EPSILON || clo + lightShoes > window.high + EPSILON) continue;
    if (hasNeedlessLayer(combo, clo + lightShoes, target)) continue;
    const penalty = wantsRainproof && !combo.outer?.garment.rainOk ? NOT_RAINPROOF_PENALTY : 0;
    const rank = weighted(breakdownOf(combo, target.clo - usualShoes)) - penalty;
    const list = fitting.get(combo.base);
    if (list) list.push({ core, rank });
    else fitting.set(combo.base, [{ core, rank }]);
    total += 1;
  }
  // Each base keeps its own share, or one good T-shirt would push out all others.
  const share = Math.ceil(beam / Math.max(1, fitting.size));

  const fresh: Candidate[] = [];
  const recent: Candidate[] = [];
  for (const list of fitting.values()) {
    if (total > beam) {
      const order = ({ core, rank }: (typeof list)[number]) => rank + NOVELTY_BONUS * newest(core.combo, novelty);
      list.sort((a, b) => order(b) - order(a));
    }
    const end = total > beam ? Math.min(share, list.length) : list.length;
    for (let i = 0; i < end; i++) {
      const { combo, clo } = list[i]!.core;
      for (const shoes of pools.shoes) {
        const sum = clo + shoes.clo;
        if (!within(sum, window) && !within(sum + extras(combo.bottom), window)) continue;
        if (hasNeedlessLayer(combo, sum, target)) continue;
        const full = { ...combo, shoes };
        const look = lookIds(coreIds(full), categoryOf);
        const key = [...look].sort().join(' ');
        // The same look with another T-shirt underneath may follow, once there is no other look.
        if (offered.has(key) && offeredCores.has(coreIds(full).sort().join(' '))) continue;
        if (never.has(key)) {
          rejected = true;
          continue;
        }
        const rank =
          weighted(breakdownOf(full, target.clo)) -
          (wantsRainproof && !combo.outer?.garment.rainOk ? NOT_RAINPROOF_PENALTY : 0) -
          (passed.has(key) ? PASSED_PENALTY : 0);
        const days = worn.get(key);
        const dressed = Math.max(sum, Math.min(target.clo, sum + extras(combo.bottom)));
        const candidate: Candidate = {
          combo: full, clo: sum, look, key, warmth: warmthScore(dressed, target.clo),
          fit: dressed < target.clo - LIGHT_CLO - EPSILON ? 2 : 0, tier: 0, rank, overlap: 0,
        };
        if (days === undefined) {
          fresh.push(candidate);
        } else {
          // The longer ago, the sooner it may come back.
          const tired = rank - WORN_PENALTY * (1 - days / WORN_REST_DAYS);
          recent.push({ ...candidate, tier: days <= 1 ? 2 : 1, rank: tired });
        }
      }
    }
  }
  const everything = [...fresh, ...recent];
  judgeFit(everything);
  const looks = new Set(fresh.filter(({ fit, key }) => fit === 0 && !offered.has(key)).map(({ key }) => key)).size;
  // Better something worn lately than something new that does not suit the day.
  const wornToo = looks < MIN_FRESH || (looks < count && fresh.some(({ fit }) => fit > 0));
  return { candidates: wornToo ? everything : fresh, cut: total > beam, rejected };
}

/** Being new must not make up for being cold. When everything is light, only the differences count. */
function judgeFit(candidates: Candidate[]): void {
  let best = 0;
  for (const { warmth } of candidates) best = Math.max(best, warmth);
  const allLight = candidates.every(({ fit }) => fit === 2);
  for (const candidate of candidates) {
    if (candidate.fit === 2 && !allLight) continue;
    candidate.fit = candidate.warmth < NEW_WARMTH_SHARE * best - EPSILON ? 1 : 0;
  }
}

const coreIds = ({ base, mid, outer, bottom, shoes }: Combo): string[] =>
  [base, mid, outer, bottom, shoes].flatMap((piece) => (piece ? [piece.garment.id] : []));

function jaccard(ids: readonly string[], others: ReadonlySet<string>): number {
  let shared = 0;
  for (const id of ids) if (others.has(id)) shared += 1;
  return shared / (ids.length + others.size - shared);
}

const isRare = ({ base, mid, outer, bottom }: Combo): boolean =>
  base.rare || bottom.rare || mid?.rare === true || outer?.rare === true;

/** One at a time: the best that is not too much like what was already picked or offered. */
function select(candidates: Candidate[], count: number, input: SuggestInput): Candidate[] {
  const { exclude, garments } = input;
  const avoid = (others: ReadonlySet<string>) => {
    for (const candidate of candidates) {
      candidate.overlap = Math.max(candidate.overlap, jaccard(candidate.look, others));
    }
  };
  const categories = new Map(garments.map(({ id, category }) => [id, category]));
  // Enough to keep "Show others" different, without slowing down after many taps.
  for (const offered of exclude.slice(-10)) avoid(new Set(lookIds(offered, (id) => categories.get(id))));

  let left = candidates;
  const usedBases = new Set<string>();
  const usedLooks = new Set(exclude.map((ids) => lookKey(ids, (id) => categories.get(id))));
  const offered = new Set(exclude.flat());
  const novelty = noveltyOf(input, offered);
  const chosen: Candidate[] = [];
  while (chosen.length < count && left.length > 0) {
    // The same look with another T-shirt underneath is better than nothing, but only just.
    let choices = prefer(left, ({ key }) => !usedLooks.has(key));
    // First what suits the day, then what was not worn lately.
    const order = ({ fit, tier }: Candidate) => fit * 3 + tier;
    const first = choices.reduce((least, choice) => Math.min(least, order(choice)), Infinity);
    choices = choices.filter((choice) => order(choice) === first);
    // "Show others" starts with clothes that were added today, then with others not offered yet.
    const level = choices.reduce((most, { combo }) => Math.max(most, newest(combo, novelty)), 0);
    choices = choices.filter(({ combo }) => newest(combo, novelty) === level);
    choices = prefer(choices, ({ combo }) => !usedBases.has(combo.base.garment.id));
    // The last place is for something rarely worn, unless that is in already.
    if (count >= 3 && chosen.length === count - 1 && !chosen.some(({ combo }) => isRare(combo))) {
      choices = prefer(choices, ({ combo }) => isRare(combo));
    }
    let best = choices[0]!;
    for (const choice of choices) if (value(choice) > value(best) + EPSILON) best = choice;

    chosen.push(best);
    left = left.filter((candidate) => candidate !== best);
    usedBases.add(best.combo.base.garment.id);
    usedLooks.add(best.key);
    for (const id of coreIds(best.combo)) offered.add(id);
    avoid(new Set(best.look));
  }
  return chosen;
}

/** The ones that pass, or all of them when none does. */
function prefer(candidates: Candidate[], passes: (candidate: Candidate) => boolean): Candidate[] {
  const preferred = candidates.filter(passes);
  return preferred.length > 0 ? preferred : candidates;
}

const value = ({ rank, overlap }: Candidate): number => 0.7 * rank - 0.3 * overlap;

/** Adds socks to shorts, and headwear where it suits. */
function dress(chosen: Candidate[], pools: Pools, window: Window, target: Target): OutfitPlan[] {
  const usedHeads = new Set<Piece>();
  const needsBeanie = pools.head.some(({ garment }) => garment.category === 'beanie');
  // At most one is presented as the rare one.
  const rareOne = chosen.findLast(({ combo }) => isRare(combo));
  return chosen.map((candidate, index) => {
    const socks = isShorts(candidate.combo.bottom) && pools.socks.length > 0 ? [...pools.socks, null] : [null];
    let best: { combo: Combo; value: number } | null = null;
    for (const sock of socks) {
      for (const head of needsBeanie ? pools.head : [null, ...pools.head]) {
        const clo = candidate.clo + (sock?.clo ?? 0) + (head?.clo ?? 0);
        const combo = { ...candidate.combo, socks: sock, head };
        // A cap must not make the hoodie needless. A beanie is never left out for that.
        if (!needsBeanie && (!within(clo, window) || hasNeedlessLayer(combo, clo, target))) continue;
        let score = weighted(breakdownOf(combo, target.clo));
        // Shorts go with socks if there are any.
        if (sock) score += 1;
        // A cap is a matter of mood, so offer it with every other outfit.
        if (head?.garment.category === 'hat') score += index % 2 === 0 ? 0.03 : -0.1;
        if (head && usedHeads.has(head)) score -= 0.02;
        if (!best || score > best.value + EPSILON) best = { combo, value: score };
      }
    }
    const combo = best?.combo ?? candidate.combo;
    if (combo.head) usedHeads.add(combo.head);
    const breakdown = breakdownOf(combo, target.clo);
    return {
      items: OUTFIT_SLOTS.flatMap((slot) => {
        const piece = combo[slot];
        return piece ? [{ slot, garmentId: piece.garment.id }] : [];
      }),
      score: weighted(breakdown),
      breakdown,
      rare: candidate === rareOne,
    };
  });
}
