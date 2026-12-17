import { CATEGORY_INFO } from '@/wardrobe/categories';
import type { Slot } from '@/wardrobe/types';

import { OUTFIT_SLOTS, type OutfitPlan, type SuggestInput, type SuggestProblem, type SuggestResult } from '../types';
import { daysBetween, headwearAllowed, inSeason, isDetail, seasonOf, shortsAllowed } from './rules';
import { breakdownOf, toPiece, weighted, type Combo, type Piece } from './score';
import { MAX_OVER, MAX_UNDER, NEAR_LIMIT, targetClo } from './warmth';

const WORN_REST_DAYS = 14;
const PASSED_REST_DAYS = 3;
/** With fewer fresh combinations than this, recently worn ones may come back. */
const MIN_FRESH = 3;
/** Taken off the score to rank, never off the score we report. */
const PASSED_PENALTY = 0.1;
const WORN_PENALTY = 0.25;
const NOT_RAINPROOF_PENALTY = 0.1;
/** Only call something rarely worn once there is a history to compare with. */
const RARE_MIN_HISTORY = 5;
const RARE_MIN_OWNED_DAYS = 14;

/** Kept per slot before combining. Every level of warmth always keeps its best garment. */
const POOL = { base: 10, mid: 8, outer: 6, bottom: 8, shoes: 6 } as const;
const BEAM = 400;
const EPSILON = 1e-9;

type Pools = Record<Slot, Piece[]>;
type Candidate = { combo: Combo; clo: number; rank: number; overlap: number };
type Window = { low: number; high: number; tooLight: boolean };

/** Socks and headwear are details: an outfit is the same one with another beanie. */
const combinationKey = (ids: readonly string[]): string => [...ids].sort().join(' ');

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

function finish({ outfits, tooLight }: { outfits: OutfitPlan[]; tooLight: boolean }, count: number): SuggestResult {
  const problem: SuggestProblem | null = outfits.length < count ? { kind: 'exhausted' } : null;
  return { outfits, problem, tooLight };
}

/** Everything that may be worn on this day, per slot. */
function collect({ garments, weather, history, taste }: SuggestInput): Pools {
  const season = seasonOf(weather.date);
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
    const fits = inSeason(garment, season);
    // T-shirts out of season still work under a layer; `combineCores` takes care of that.
    if (!fits && slot !== 'base') continue;
    if (garment.category === 'shorts' && !shortsAllowed(weather)) continue;
    if (slot === 'head' && !headwearAllowed(garment, weather)) continue;
    const days = lastWorn.get(garment.id);
    pools[slot].push(
      toPiece(garment, {
        inSeason: fits,
        taste: taste[garment.id],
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

const isRainproof = ({ garment }: Piece): boolean => garment.rainOk;

const missing = (pools: Pools) => (['base', 'bottom', 'shoes'] as const).filter((slot) => pools[slot].length === 0);

/** The most promising garments of a slot, with all levels of warmth and one rarely worn. */
function narrow(pieces: Piece[], limit: number, wet: boolean): Piece[] {
  if (pieces.length <= limit) return pieces;
  const merit = (piece: Piece) =>
    piece.taste * 0.3 + piece.freshness * 0.1 - (piece.busy ? 0.02 : 0) + (wet && piece.garment.rainOk ? 0.1 : 0);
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

function run(input: SuggestInput, all: Pools, count: number, scale: number) {
  const { weather } = input;
  const target = targetClo(weather.feelsDay, input.warmthOffset);
  const pools: Pools = { ...all };
  for (const slot of ['base', 'mid', 'outer', 'bottom', 'shoes'] as const) {
    pools[slot] = narrow(all[slot], POOL[slot] * scale, weather.wet);
  }
  const beam = BEAM * scale;
  const cores = combineCores(pools);
  const extras = warmestExtras(pools);
  const window = findWindow(cores, pools.shoes, extras, target);
  const { candidates, cut } = rankCandidates(input, pools, cores, extras, window, target, beam);
  const chosen = select(candidates, count, input.exclude);
  const narrowed = cut || (['base', 'mid', 'outer', 'bottom', 'shoes'] as const).some(
    (slot) => pools[slot].length < all[slot].length,
  );
  return { outfits: dress(chosen, pools, window, target), tooLight: window.tooLight, narrowed };
}

type Core = { combo: Combo; clo: number };

/** Everything but shoes, socks and headwear. */
function combineCores(pools: Pools): Core[] {
  const cores: Core[] = [];
  for (const base of pools.base) {
    for (const mid of [null, ...pools.mid]) {
      for (const outer of [null, ...pools.outer]) {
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

/** How warm outfits may be today, given what there is to wear. */
function findWindow(cores: Core[], shoes: Piece[], extras: (bottom: Piece) => number, target: number): Window {
  const steps = [...new Set(shoes.map(({ clo }) => clo))];
  const warmestShoes = Math.max(...steps);
  let most = 0;
  for (const { combo, clo } of cores) most = Math.max(most, clo + warmestShoes + extras(combo.bottom));
  const low = target - MAX_UNDER;
  if (most < low - EPSILON) return { low: most - NEAR_LIMIT, high: Infinity, tooLight: true };

  let lightest = Infinity;
  for (const { combo, clo } of cores) {
    const extra = extras(combo.bottom);
    for (const step of steps) {
      const total = clo + step;
      if (total >= low) lightest = Math.min(lightest, total);
      else if (total + extra >= low) lightest = Math.min(lightest, total + extra);
    }
  }
  const high = target + MAX_OVER;
  return { low, high: lightest <= high ? high : lightest + NEAR_LIMIT, tooLight: false };
}

const within = (clo: number, { low, high }: Window): boolean => clo >= low - EPSILON && clo <= high + EPSILON;

function rankCandidates(
  { garments, weather, history, exclude }: SuggestInput,
  pools: Pools,
  cores: Core[],
  extras: (bottom: Piece) => number,
  window: Window,
  target: number,
  beam: number,
): { candidates: Candidate[]; cut: boolean } {
  const details = new Set(garments.filter(isDetail).map(({ id }) => id));
  const keyOf = (ids: readonly string[]) => combinationKey(ids.filter((id) => !details.has(id)));
  const never = new Set([...history.rejected.map(({ garmentIds }) => garmentIds), ...exclude].map(keyOf));
  const passed = new Set(
    history.passed
      .filter(({ date }) => daysBetween(date, weather.date) <= PASSED_REST_DAYS)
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
    const penalty = wantsRainproof && !combo.outer?.garment.rainOk ? NOT_RAINPROOF_PENALTY : 0;
    const rank = weighted(breakdownOf(combo, target - usualShoes)) - penalty;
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
    if (total > beam) list.sort((a, b) => b.rank - a.rank);
    const end = total > beam ? Math.min(share, list.length) : list.length;
    for (let i = 0; i < end; i++) {
      const { combo, clo } = list[i]!.core;
      for (const shoes of pools.shoes) {
        const sum = clo + shoes.clo;
        if (!within(sum, window) && !within(sum + extras(combo.bottom), window)) continue;
        const full = { ...combo, shoes };
        const key = combinationKey(coreIds(full));
        if (never.has(key)) continue;
        const rank =
          weighted(breakdownOf(full, target)) -
          (wantsRainproof && !combo.outer?.garment.rainOk ? NOT_RAINPROOF_PENALTY : 0) -
          (passed.has(key) ? PASSED_PENALTY : 0);
        const days = worn.get(key);
        const candidate = { combo: full, clo: sum, rank, overlap: 0 };
        if (days === undefined) fresh.push(candidate);
        // The longer ago, the sooner it may come back.
        else recent.push({ ...candidate, rank: rank - WORN_PENALTY * (2 - days / WORN_REST_DAYS) });
      }
    }
  }
  return { candidates: fresh.length < MIN_FRESH ? [...fresh, ...recent] : fresh, cut: total > beam };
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
function select(candidates: Candidate[], count: number, exclude: string[][]): Candidate[] {
  const ids = new Map(candidates.map((candidate) => [candidate, coreIds(candidate.combo)]));
  const avoid = (others: ReadonlySet<string>) => {
    for (const candidate of candidates) {
      candidate.overlap = Math.max(candidate.overlap, jaccard(ids.get(candidate)!, others));
    }
  };
  // Enough to keep "Show others" different, without slowing down after many taps.
  for (const offered of exclude.slice(-10)) avoid(new Set(offered));

  const left = new Set(candidates);
  const usedBases = new Set<string>();
  const chosen: Candidate[] = [];
  while (chosen.length < count && left.size > 0) {
    const newBase = [...left].filter(({ combo }) => !usedBases.has(combo.base.garment.id));
    let choices = newBase.length > 0 ? newBase : [...left];
    // The last place is for something rarely worn, unless that is in already.
    const keepPlace = count >= 3 && chosen.length === count - 1 && !chosen.some(({ combo }) => isRare(combo));
    const rare = keepPlace ? choices.filter(({ combo }) => isRare(combo)) : [];
    if (rare.length > 0) choices = rare;
    let best = choices[0]!;
    for (const choice of choices) if (value(choice) > value(best) + EPSILON) best = choice;

    chosen.push(best);
    left.delete(best);
    usedBases.add(best.combo.base.garment.id);
    avoid(new Set(ids.get(best)));
  }
  return chosen;
}

const value = ({ rank, overlap }: Candidate): number => 0.7 * rank - 0.3 * overlap;

/** Adds socks to shorts, and headwear where it suits. */
function dress(chosen: Candidate[], pools: Pools, window: Window, target: number): OutfitPlan[] {
  const usedHeads = new Set<Piece>();
  // At most one is presented as the rare one.
  const rareOne = chosen.findLast(({ combo }) => isRare(combo));
  return chosen.map((candidate, index) => {
    const socks = isShorts(candidate.combo.bottom) && pools.socks.length > 0 ? [...pools.socks, null] : [null];
    let best: { combo: Combo; value: number } | null = null;
    for (const sock of socks) {
      for (const head of [null, ...pools.head]) {
        if (!within(candidate.clo + (sock?.clo ?? 0) + (head?.clo ?? 0), window)) continue;
        const combo = { ...candidate.combo, socks: sock, head };
        let score = weighted(breakdownOf(combo, target));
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
    const breakdown = breakdownOf(combo, target);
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
