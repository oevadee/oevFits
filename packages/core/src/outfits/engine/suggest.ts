import { CATEGORY_INFO } from '../../wardrobe/categories';
import type { Category, Slot } from '../../wardrobe/types';

import {
  OUTFIT_SLOTS, type OutfitPlan, type Style, type SuggestInput, type SuggestProblem, type SuggestResult,
} from '../types';
import { idsKey, lookIds, lookKey } from './look';
import {
  daysBetween, headwearAllowed, inSeason, isDetail, isFreezing, layersFor, shortsAllowed, showsLegs, tightsWanted,
} from './rules';
import { bodyOf, breakdownOf, legsOf, toPiece, warmthScore, weighted, type Combo, type Piece } from './score';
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
const POOL = { base: 10, dress: 8, mid: 8, outer: 6, bottom: 8, shoes: 6 } as const;
const NARROWED = ['base', 'dress', 'mid', 'outer', 'bottom', 'shoes'] as const;
const BEAM = 400;
/** In clo. Warmth levels this close are one level when narrowing down. */
const LEVEL_STEP = 0.04;
const EPSILON = 1e-9;

type Pools = Record<Slot, Piece[]>;
type Candidate = {
  combo: Combo;
  clo: number;
  /** What you see of it. Two candidates can share a look, with another T-shirt underneath. */
  look: string[];
  key: string;
  /** Everything but headwear, socks and bag. Two candidates never share it. */
  core: string;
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
/** What goes with a candidate. Every one of them makes another outfit. */
type Variant = { head: Piece | null; socks: Piece | null; bag: Piece | null };
/** Per core, the variants that are not to be offered: they were already, or were rejected. */
type Taken = Map<string, Set<string>>;
/** What was offered or rejected before, worked out once per run for ranking and selecting. */
type Past = { categoryOf: (id: string) => Category | undefined; taken: Taken };
type Window = { low: number; high: number; tooLight: boolean };
type Layers = { mid: boolean; outer: boolean };
/** `needs`: the layers that every outfit has today. */
type Target = { clo: number; wet: boolean; needs: Layers; tights: boolean };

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

/**
 * The locked garments by slot, as long as they can be worn. The last one of a slot wins. A dress takes
 * the place of a base and a bottom, so a locked dress goes before them.
 */
function lockedBySlot({ garments, locked = [] }: SuggestInput): Map<Slot, string> {
  const wanted = new Set(locked);
  const bySlot = new Map<Slot, string>();
  for (const garment of garments) {
    if (wanted.has(garment.id) && garment.status === 'available') bySlot.set(CATEGORY_INFO[garment.category].slot, garment.id);
  }
  if (bySlot.has('dress')) {
    bySlot.delete('base');
    bySlot.delete('bottom');
  }
  return bySlot;
}

/** Slots that stay empty today, because a lock in another slot takes their place. */
function shutOut(locks: ReadonlyMap<Slot, string>): Set<Slot> {
  if (locks.has('dress')) return new Set(['base', 'bottom']);
  return locks.has('base') || locks.has('bottom') ? new Set(['dress']) : new Set();
}

/** Everything that may be worn on this day, per slot. A locked slot holds only its locked garment. */
function collect(input: SuggestInput): Pools {
  const { garments, weather, history, taste, pairs, occasion } = input;
  const locks = lockedBySlot(input);
  const likedWith = indexPairs(pairs);
  const lastWorn = new Map<string, number>();
  for (const { date, garmentIds } of history.worn) {
    const days = daysBetween(date, weather.date);
    for (const id of garmentIds) lastWorn.set(id, Math.min(days, lastWorn.get(id) ?? Infinity));
  }
  const ownedSince = Date.parse(`${weather.date}T00:00:00Z`) - RARE_MIN_OWNED_DAYS * 86_400_000;

  const pools: Pools = { head: [], outer: [], mid: [], base: [], dress: [], bag: [], bottom: [], socks: [], shoes: [] };
  const closed = shutOut(locks);
  for (const garment of [...garments].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    if (garment.status !== 'available') continue;
    const { slot } = CATEGORY_INFO[garment.category];
    if (closed.has(slot)) continue;
    const lock = locks.get(slot);
    // What the owner locked in was chosen for today, whatever the occasion.
    if (occasion && lock !== garment.id && !garment.occasions.includes(occasion)) continue;
    if (lock !== undefined && lock !== garment.id) continue;
    // What the owner locked in is worn whatever the day. Layers around it make up for the weather.
    const fits = inSeason(garment, weather) || lock !== undefined;
    if (lock === undefined) {
      // T-shirts out of season still work under a layer; `combineCores` takes care of that.
      if (!fits && slot !== 'base') continue;
      if (garment.category === 'shorts' && !shortsAllowed(weather)) continue;
      if (slot === 'head' && !headwearAllowed(garment, weather)) continue;
    }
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
  if (pools.mid.length + pools.outer.length === 0) {
    pools.base = pools.base.filter((piece) => piece.inSeason);
    pools.dress = pools.dress.filter((piece) => piece.inSeason);
  }
  for (const slot of locks.keys()) pools[slot] = pools[slot].map((piece) => ({ ...piece, locked: true }));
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

/** A dress does for both a base and a bottom. */
const missing = (pools: Pools) =>
  (['base', 'bottom', 'shoes'] as const).filter(
    (slot) => pools[slot].length === 0 && (slot === 'shoes' || pools.dress.length === 0),
  );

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
    // Close enough counts as one level, or a slot with many kinds of garment would keep too many.
    const level = `${Math.round(piece.clo / LEVEL_STEP)} ${piece.inSeason}`;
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

const newest = ({ base, dress, mid, outer, bottom, shoes }: Combo, novelty: Novelty): number =>
  Math.max(novelty(base), novelty(dress), novelty(mid), novelty(outer), novelty(bottom), novelty(shoes));

function run(input: SuggestInput, all: Pools, count: number, scale: number) {
  const { weather } = input;
  const cold = layersFor(weather);
  const locks = lockedBySlot(input);
  // A locked layer is worn even when the day does not ask for one.
  const needs = {
    mid: (cold.mid || locks.has('mid')) && all.mid.length > 0,
    outer: (cold.outer || locks.has('outer')) && all.outer.length > 0,
  };
  const target: Target = {
    clo: targetClo(weather.feelsDay, input.warmthOffset), wet: weather.wet, needs, tights: tightsWanted(weather),
  };
  const pools: Pools = { ...all };
  const novelty = noveltyOf(input, new Set(input.exclude.flat()));
  for (const slot of NARROWED) pools[slot] = narrow(all[slot], POOL[slot] * scale, weather.wet, novelty);
  const beam = BEAM * scale;
  const cores = combineCores(pools, needs);
  const extras = warmestExtras(pools, target);
  const window = findWindow(cores, pools.shoes, extras, target);
  if (!window) return { outfits: [], tooLight: false, narrowed: false, possible: false, rejected: false };
  const categories = new Map(input.garments.map(({ id, category }) => [id, category]));
  const past: Past = {
    categoryOf: (id) => categories.get(id),
    // `select` adds to it, so each run has its own.
    taken: takenFrom(input.garments, [...input.exclude, ...input.history.rejected.map(({ garmentIds }) => garmentIds)]),
  };
  const { candidates, cut, rejected } = rankCandidates(input, pools, cores, extras, window, target, beam, novelty, past);
  const outfits = select(candidates, count, input, pools, target, past);
  const narrowed = cut || NARROWED.some((slot) => pools[slot].length < all[slot].length);
  const tooLight = window.tooLight || (isFreezing(weather) && !needs.mid);
  return { outfits, tooLight, narrowed, possible: true, rejected };
}

type Core = { combo: Combo; clo: number };

const EMPTY = { base: null, dress: null, bottom: null, shoes: null, head: null, socks: null, bag: null };

/** Everything but shoes, socks, headwear and bag: a base with a bottom, or a dress, and the layers over them. */
function combineCores(pools: Pools, needs: Layers): Core[] {
  const cores: Core[] = [];
  const bodies: Piece[] = [...pools.base, ...(pools.dress)];
  for (const body of bodies) {
    const isDress = CATEGORY_INFO[body.garment.category].slot === 'dress';
    for (const mid of needs.mid ? pools.mid : [null, ...pools.mid]) {
      for (const outer of needs.outer ? pools.outer : [null, ...pools.outer]) {
        if (!body.inSeason && !mid && !outer) continue;
        const top = body.clo + (mid?.clo ?? 0) + (outer?.clo ?? 0);
        if (isDress) {
          cores.push({ combo: { ...EMPTY, dress: body, mid, outer }, clo: top });
          continue;
        }
        for (const bottom of pools.bottom) {
          cores.push({ combo: { ...EMPTY, base: body, mid, outer, bottom }, clo: top + bottom.clo });
        }
      }
    }
  }
  return cores;
}

const warmest = (pieces: readonly (Piece | null)[]): number => pieces.reduce((max, piece) => Math.max(max, piece?.clo ?? 0), 0);

/** How much headwear and what goes on the legs can add. Worked out once: it is asked for every core. */
function warmestExtras(pools: Pools, target: Target): (combo: Combo) => number {
  const head = warmest(pools.head);
  if (isLocked(pools.socks)) {
    const locked = head + warmest(pools.socks);
    return () => locked;
  }
  const tights = pools.socks.filter(isTights);
  const socks = head + warmest(pools.socks.filter((piece) => !isTights(piece)));
  const skirt = target.tights && tights.length > 0 ? head + warmest(tights) : socks;
  return (combo) => {
    const category = legsOf(combo).garment.category;
    if (!showsLegs(category)) return head;
    return category === 'shorts' ? socks : skirt;
  };
}

/** Whether the outfit would do without its mid or outer layer. A rain jacket has another reason. */
function hasNeedlessLayer({ mid, outer }: Combo, clo: number, target: Target): boolean {
  if (mid && !target.needs.mid && isEnough(clo - mid.clo, target.clo)) return true;
  return outer !== null && !target.needs.outer && !(target.wet && outer.garment.rainOk) && isEnough(clo - outer.clo, target.clo);
}

/** How warm outfits may be today, given what there is to wear. Null when every layer is too much. */
function findWindow(
  cores: Core[], shoes: Piece[], extras: (combo: Combo) => number, target: Target,
): Window | null {
  const steps = [...new Set(shoes.map(({ clo }) => clo))];
  const warmestShoes = Math.max(...steps);
  let most = 0;
  for (const { combo, clo } of cores) most = Math.max(most, clo + warmestShoes + extras(combo));
  const low = target.clo - MAX_UNDER;
  if (most < low - EPSILON) return { low: most - NEAR_LIMIT, high: Infinity, tooLight: true };

  let lightest = Infinity;
  for (const { combo, clo } of cores) {
    const extra = extras(combo);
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

function rankCandidates(
  { garments, weather, history, exclude, count, style }: SuggestInput,
  pools: Pools,
  cores: Core[],
  extras: (combo: Combo) => number,
  window: Window,
  target: Target,
  beam: number,
  novelty: Novelty,
  { categoryOf, taken }: Past,
): { candidates: Candidate[]; cut: boolean; rejected: boolean } {
  const keyOf = (ids: readonly string[]) => lookKey(ids, categoryOf);
  const offered = new Set(exclude.map(keyOf));
  const rejectedCores = takenFrom(garments, history.rejected.map(({ garmentIds }) => garmentIds));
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

  const lightest = (pieces: Piece[]) => Math.min(...pieces.map(({ clo }) => clo));
  const lightShoes = lightest(pools.shoes);
  // A base can be swapped for another, a dress for another dress.
  const lightBody = { base: lightest(pools.base), dress: lightest(pools.dress) };
  const warmBody = { base: warmest(pools.base), dress: warmest(pools.dress) };
  const warmShoes = warmest(pools.shoes);
  const usualShoes = (lightShoes + warmShoes) / 2;
  const wantsRainproof = weather.wet && pools.outer.some(isRainproof);

  const fitting = new Map<Piece, { core: Core; rank: number }[]>();
  let total = 0;
  for (const core of cores) {
    const { combo, clo } = core;
    const body = bodyOf(combo);
    const kind = combo.dress ? 'dress' : 'base';
    // Layers and pants decide whether an outfit suits the day. Which T-shirt, shoes or beanie go with
    // them makes it better or worse, but never impossible: otherwise some pairs could never be had.
    const atMost = clo - body.clo + warmBody[kind] + warmShoes + extras(combo);
    const atLeast = clo - body.clo + lightBody[kind] + lightShoes;
    if (atMost < window.low - EPSILON || atLeast > window.high + EPSILON) continue;
    if (hasNeedlessLayer(combo, atLeast, target)) continue;
    const penalty = wantsRainproof && !combo.outer?.garment.rainOk ? NOT_RAINPROOF_PENALTY : 0;
    const rank = weighted(breakdownOf(combo, target.clo - usualShoes, style)) - penalty;
    const list = fitting.get(body);
    if (list) list.push({ core, rank });
    else fitting.set(body, [{ core, rank }]);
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
        const full = { ...combo, shoes };
        const look = lookIds(coreIds(full), categoryOf);
        const key = idsKey(look);
        const coreKey = idsKey(coreIds(full));
        const used = taken.get(coreKey);
        if (used && variantsOf(full, pools, target).every((variant) => used.has(variantKey(variant)))) {
          if (rejectedCores.has(coreKey)) rejected = true;
          continue;
        }
        const rank =
          weighted(breakdownOf(full, target.clo, style)) -
          (wantsRainproof && !combo.outer?.garment.rainOk ? NOT_RAINPROOF_PENALTY : 0) -
          (passed.has(key) ? PASSED_PENALTY : 0);
        const days = worn.get(key);
        const dressed = Math.max(sum, Math.min(target.clo, sum + extras(combo)));
        const candidate: Candidate = {
          combo: full, clo: sum, look, key, core: coreKey, warmth: warmthScore(dressed, target.clo),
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

const coreIds = ({ base, dress, mid, outer, bottom, shoes }: Combo): string[] =>
  [base, dress, mid, outer, bottom, shoes].flatMap((piece) => (piece ? [piece.garment.id] : []));

function jaccard(ids: readonly string[], others: ReadonlySet<string>): number {
  let shared = 0;
  for (const id of ids) if (others.has(id)) shared += 1;
  return shared / (ids.length + others.size - shared);
}

const isRare = ({ base, dress, mid, outer, bottom }: Combo): boolean =>
  [base, dress, mid, outer, bottom].some((piece) => piece?.rare === true);

/**
 * One at a time: the best that is not too much like what was already picked or offered. A look comes
 * back with another T-shirt, beanie, cap or socks once every other look had its turn, so in the end
 * every combination there is gets offered.
 */
function select(
  candidates: Candidate[], count: number, input: SuggestInput, pools: Pools, target: Target, { categoryOf, taken }: Past,
): OutfitPlan[] {
  const { exclude } = input;
  const avoid = (others: ReadonlySet<string>) => {
    for (const candidate of candidates) {
      candidate.overlap = Math.max(candidate.overlap, jaccard(candidate.look, others));
    }
  };
  // Enough to keep "Show others" different, without slowing down after many taps.
  for (const ids of exclude.slice(-10)) avoid(new Set(lookIds(ids, categoryOf)));

  const lookUses = new Map<string, number>();
  for (const ids of exclude) addOne(lookUses, lookKey(ids, categoryOf));
  const offered = new Set(exclude.flat());
  const novelty = noveltyOf(input, offered);
  const usedBases = new Set<string>();
  const usedDetails = new Map<string, number>();
  const chosen: { combo: Combo; isRare: boolean }[] = [];
  let left = candidates;
  while (chosen.length < count && left.length > 0) {
    const fewest = left.reduce((least, { key }) => Math.min(least, lookUses.get(key) ?? 0), Infinity);
    let choices = left.filter(({ key }) => (lookUses.get(key) ?? 0) === fewest);
    // First what suits the day, then what was not worn lately.
    const order = ({ fit, tier }: Candidate) => fit * 3 + tier;
    const first = choices.reduce((least, choice) => Math.min(least, order(choice)), Infinity);
    choices = choices.filter((choice) => order(choice) === first);
    // "Show others" starts with clothes that were added today, then with others not offered yet.
    const level = choices.reduce((most, { combo }) => Math.max(most, newest(combo, novelty)), 0);
    choices = choices.filter(({ combo }) => newest(combo, novelty) === level);
    choices = prefer(choices, ({ combo }) => !usedBases.has(bodyOf(combo).garment.id));
    // The last place is for something rarely worn, unless that is in already.
    if (count >= 3 && chosen.length === count - 1 && !chosen.some((other) => other.isRare)) {
      choices = prefer(choices, ({ combo }) => isRare(combo));
    }
    let best = choices[0]!;
    for (const choice of choices) if (value(choice) > value(best) + EPSILON) best = choice;

    const used = taken.get(best.core) ?? new Set<string>();
    taken.set(best.core, used);
    const variants = variantsOf(best.combo, pools, target).filter((variant) => !used.has(variantKey(variant)));
    const variant = bestVariant(variants, best.combo, target, chosen.length, novelty, usedDetails, input.style);
    used.add(variantKey(variant));
    if (variants.length <= 1) left = left.filter((candidate) => candidate !== best);
    chosen.push({ combo: { ...best.combo, ...variant }, isRare: isRare(best.combo) });
    usedBases.add(bodyOf(best.combo).garment.id);
    addOne(lookUses, best.key);
    for (const piece of [variant.head, variant.socks, variant.bag]) if (piece) addOne(usedDetails, piece.garment.id);
    for (const id of [...coreIds(best.combo), ...detailIds(variant)]) offered.add(id);
    avoid(new Set(best.look));
  }
  // At most one is presented as the rare one.
  const rareOne = chosen.findLastIndex((outfit) => outfit.isRare);
  return chosen.map(({ combo }, index) => toPlan(combo, target, index === rareOne, input.style));
}

const addOne = (counts: Map<string, number>, key: string) => counts.set(key, (counts.get(key) ?? 0) + 1);
const detailIds = ({ head, socks, bag }: Variant): string[] =>
  [head, socks, bag].flatMap((piece) => (piece ? [piece.garment.id] : []));
const variantKey = (variant: Variant): string => idsKey(detailIds(variant));

function takenFrom(garments: SuggestInput['garments'], outfits: readonly string[][]): Taken {
  const details = new Set(garments.filter(isDetail).map(({ id }) => id));
  const taken: Taken = new Map();
  for (const ids of outfits) {
    const core = idsKey(ids.filter((id) => !details.has(id)));
    const used = taken.get(core) ?? new Set<string>();
    used.add(idsKey(ids.filter((id) => details.has(id))));
    taken.set(core, used);
  }
  return taken;
}

/**
 * Every way to finish an outfit: what goes on bare legs, each piece of headwear that suits the day, and
 * each bag. A beanie is a must when there is one, a cap or a bag is not. Never empty.
 */
function variantsOf(core: Combo, pools: Pools, target: Target): Variant[] {
  const needsBeanie = pools.head.some(({ garment }) => garment.category === 'beanie');
  const heads = needsBeanie || isLocked(pools.head) ? pools.head : [null, ...pools.head];
  const bags = isLocked(pools.bag) ? pools.bag : [null, ...pools.bag];
  return legwearOf(core, pools, target).flatMap((socks) =>
    heads.flatMap((head) => bags.map((bag) => ({ head, socks, bag }))));
}

const isTights = ({ garment }: Piece): boolean => garment.category === 'tights';

/**
 * What may go on the legs: socks with shorts, as always. With a skirt or a dress, tights on a cool day
 * when there are some, and otherwise bare legs or socks. Nothing shows with pants. Never empty.
 */
function legwearOf(core: Combo, pools: Pools, target: Target): (Piece | null)[] {
  if (isLocked(pools.socks)) return pools.socks;
  const category = legsOf(core).garment.category;
  if (!showsLegs(category)) return [null];
  const tights = pools.socks.filter(isTights);
  const socks = pools.socks.filter((piece) => !isTights(piece));
  if (category === 'shorts') return socks.length > 0 ? socks : [null];
  if (target.tights && tights.length > 0) return tights;
  return [null, ...socks];
}

/**
 * The best way to finish the outfit, among those not offered yet. Headwear and socks first, then the
 * bag that goes best with them: trying every combination of the three takes too long.
 */
function bestVariant(
  variants: Variant[], core: Combo, target: Target, index: number, novelty: Novelty, used: ReadonlyMap<string, number>,
  style: Style | null | undefined,
): Variant {
  const groups = new Map<string, Variant[]>();
  for (const variant of variants) {
    const key = idsKey(detailIds({ ...variant, bag: null }));
    const group = groups.get(key);
    if (group) group.push(variant);
    else groups.set(key, [variant]);
  }
  const pick = (options: Variant[]) => {
    let best = options[0]!;
    let most = -Infinity;
    for (const variant of options) {
      const { head, socks, bag } = variant;
      let score = weighted(breakdownOf({ ...core, ...variant }, target.clo, style));
      // A cap is a matter of mood, so offer it with every other outfit.
      if (head?.garment.category === 'hat') score += index % 2 === 0 ? 0.03 : -0.1;
      // Take turns, and start with what was not offered yet.
      for (const piece of [head, socks, bag]) score += piece ? novelty(piece) - 0.1 * (used.get(piece.garment.id) ?? 0) : 0;
      if (score > most + EPSILON) {
        best = variant;
        most = score;
      }
    }
    return best;
  };
  const first = pick([...groups.values()].map((group) => ({ ...group[0]!, bag: null })));
  return pick(groups.get(idsKey(detailIds(first)))!);
}

const isLocked = (pieces: Piece[]): boolean => pieces.some((piece) => piece.locked === true);

/** The ones that pass, or all of them when none does. */
function prefer(candidates: Candidate[], passes: (candidate: Candidate) => boolean): Candidate[] {
  const preferred = candidates.filter(passes);
  return preferred.length > 0 ? preferred : candidates;
}

const value = ({ rank, overlap }: Candidate): number => 0.7 * rank - 0.3 * overlap;

function toPlan(combo: Combo, target: Target, rare: boolean, style: Style | null | undefined): OutfitPlan {
  const breakdown = breakdownOf(combo, target.clo, style);
  return {
    items: OUTFIT_SLOTS.flatMap((slot) => {
      const piece = combo[slot];
      return piece ? [{ slot, garmentId: piece.garment.id }] : [];
    }),
    score: weighted(breakdown),
    breakdown,
    rare,
  };
}
