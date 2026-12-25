import { CATEGORY_INFO } from '../../wardrobe/categories';
import type { Category, Garment, GarmentDetails, Slot } from '../../wardrobe/types';

import { OUTFIT_SLOTS, type OutfitItem } from '../types';
import { toOklch } from './colour';
import { idsKey } from './look';
import { cloOf } from './warmth';

/**
 * One garment of a friend's outfit, as a post carries it: no name, no photo, nothing that tells
 * which garment it is.
 */
export type LookPiece = Pick<GarmentDetails, 'category' | 'colors' | 'pattern' | 'warmth'>;

export type StealInput = {
  /** The friend's outfit. At most one piece per slot counts; a later one of the same slot is left out. */
  look: readonly LookPiece[];
  /** Your wardrobe. Only available clothes are used. */
  garments: readonly Garment[];
  /** Your locked-in clothes: worn whatever the look has in their slot. */
  locked?: readonly string[];
  /** Your category switches. Clothes in a switched-off category are left out, unless locked. Null or missing: all. */
  categories?: readonly Category[] | null;
  /** How many outfits, closest first. "Try another" shows the next one. Default 5. */
  count?: number;
  /** Outfits already shown, as garment ids, so that they don't come back. */
  exclude?: readonly (readonly string[])[];
};

/**
 * How a piece of the look was matched.
 * - same: a garment of the same category.
 * - slot: another category of the same slot, such as a sweater for a hoodie.
 * - split: a top and a bottom for a dress, when you have no dress.
 * - locked: your locked-in garment fills its slot.
 * - missing: you have nothing close.
 */
export type MatchKind = 'same' | 'slot' | 'split' | 'locked' | 'missing';

export type PieceMatch = {
  /** Index into `look`. A split dress has two matches with the same index. */
  piece: number;
  garmentId: string | null;
  kind: MatchKind;
  /** 0..1, 1 is the same. 0 when missing. */
  closeness: number;
};

export type StolenOutfit = {
  /** In the order of OUTFIT_SLOTS, as Today draws outfits. Locked clothes are always in. */
  items: OutfitItem[];
  matches: PieceMatch[];
  /** 0..1, the average of the pieces of the look. */
  closeness: number;
};

export type StealResult = {
  /** Closest first. Empty when nothing of the look can be matched. */
  outfits: StolenOutfit[];
  /** Categories of the look you have nothing for, such as "no heels to match". The same for every outfit. */
  missing: Category[];
};

/** A garment of another category in the same slot always comes after every one of the same category. */
const OTHER_CATEGORY = 10;
/** OKLab distance to cost. Black to white is about 1, navy to black about 0.15. */
const COLOUR_WEIGHT = 3;
const PATTERN_COST = 0.15;
/** Per clo of difference. */
const WARMTH_WEIGHT = 0.5;
/** A garment with no known colours, or a look piece with none. */
const UNKNOWN_COLOUR = 0.3;
/** For a dress split in two, a skirt is closer to it than pants. */
const NOT_SKIRT = 0.3;
/** Candidates kept per slot. */
const PER_SLOT = 8;
const DEFAULT_COUNT = 5;

type Lab = { l: number; a: number; b: number; share: number };
/** `gap`: how far it is from the piece. `cost` adds what ranks it, such as another category. */
type Candidate = { garmentId: string; gap: number; cost: number; kind: MatchKind };
/** A slot to fill, from one piece of the look. */
type Need = { slot: Slot; piece: number; candidates: Candidate[] };
type Fixed = { slot: Slot; garmentId: string; piece: number | null };

/** Builds the closest outfits to a friend's look from your own clothes. Deterministic. */
export function stealTheLook(input: StealInput): StealResult {
  const { look, locked = [], exclude = [] } = input;
  const count = Math.max(0, Math.floor(input.count ?? DEFAULT_COUNT));
  const enabled = input.categories ? new Set(input.categories) : null;
  const available = [...input.garments]
    .filter(({ status }) => status === 'available')
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const locks = lockedBySlot(available, locked);
  const wardrobe = available.filter(
    ({ id, category }) => !locked.includes(id) && (!enabled || enabled.has(category)),
  );
  const bySlot = new Map<Slot, Garment[]>();
  for (const garment of wardrobe) {
    const { slot } = CATEGORY_INFO[garment.category];
    bySlot.set(slot, [...(bySlot.get(slot) ?? []), garment]);
  }

  // One piece per slot.
  const pieces = new Map<Slot, number>();
  look.forEach((piece, index) => {
    const { slot } = CATEGORY_INFO[piece.category];
    if (!pieces.has(slot)) pieces.set(slot, index);
  });

  const fixed: Fixed[] = [...locks].map(([slot, garmentId]) => ({ slot, garmentId, piece: null }));
  const needs: Need[] = [];
  const missing: { piece: number; category: Category }[] = [];
  const shut = shutOut(locks);

  for (const [slot, index] of pieces) {
    const piece = look[index]!;
    const lock = locks.get(slot);
    if (lock !== undefined) {
      fixed.find((fix) => fix.garmentId === lock)!.piece = index;
      continue;
    }
    if (shut.has(slot)) {
      // A locked dress stands in for the top and the bottom of the look.
      const dress = fixed.find((fix) => fix.slot === 'dress');
      if (dress && dress.piece === null) dress.piece = index;
      else if (dress) fixed.push({ ...dress, piece: index });
      continue;
    }
    if (slot === 'dress') {
      const own = candidatesFor(piece, bySlot.get('dress') ?? [], 'same');
      // Half of a dress still has to be bought when a top or a bottom is locked.
      const halves = (['base', 'bottom'] as const).filter((half) => !pieces.has(half));
      if (own.length > 0 && !locks.has('base') && !locks.has('bottom')) {
        needs.push({ slot, piece: index, candidates: own });
        continue;
      }
      const split = halves
        .filter((half) => !locks.has(half))
        .map((half) => ({ slot: half, piece: index, candidates: candidatesFor(piece, bySlot.get(half) ?? [], 'split') }));
      for (const half of halves) {
        const lock = locks.get(half);
        if (lock !== undefined) fixed.find((fix) => fix.garmentId === lock)!.piece = index;
      }
      const usable = split.filter(({ candidates }) => candidates.length > 0);
      if (usable.length === 0 && split.length > 0) missing.push({ piece: index, category: piece.category });
      needs.push(...usable);
      continue;
    }
    const candidates = candidatesFor(piece, bySlot.get(slot) ?? [], 'same');
    if (candidates.length === 0) missing.push({ piece: index, category: piece.category });
    else needs.push({ slot, piece: index, candidates });
  }

  const seen = new Set(exclude.map(idsKey));
  const combos = bestCombos(needs, count + seen.size);
  const outfits: StolenOutfit[] = [];
  for (const combo of combos) {
    const outfit = build(look.length, fixed, needs, combo, missing);
    if (seen.has(idsKey(outfit.items.map(({ garmentId }) => garmentId)))) continue;
    if (outfit.items.length === 0) continue;
    outfits.push(outfit);
    if (outfits.length >= count) break;
  }
  return { outfits, missing: missing.map(({ category }) => category) };
}

/** The locked garments by slot. A dress takes the place of a base and a bottom. */
function lockedBySlot(available: readonly Garment[], locked: readonly string[]): Map<Slot, string> {
  const bySlot = new Map<Slot, string>();
  for (const garment of available) {
    if (locked.includes(garment.id)) bySlot.set(CATEGORY_INFO[garment.category].slot, garment.id);
  }
  if (bySlot.has('dress')) {
    bySlot.delete('base');
    bySlot.delete('bottom');
  }
  return bySlot;
}

/** Slots that stay empty, because a lock in another slot takes their place. */
function shutOut(locks: ReadonlyMap<Slot, string>): Set<Slot> {
  return locks.has('dress') ? new Set(['base', 'bottom']) : new Set();
}

function candidatesFor(piece: LookPiece, garments: readonly Garment[], kind: 'same' | 'split'): Candidate[] {
  return garments
    .map((garment) => {
      const gap = pieceGap(piece, garment);
      let cost = gap;
      let matched: MatchKind = kind;
      if (kind === 'split') {
        if (CATEGORY_INFO[garment.category].slot === 'bottom' && garment.category !== 'skirt') cost += NOT_SKIRT;
      } else if (garment.category !== piece.category) {
        cost += OTHER_CATEGORY;
        matched = 'slot';
      }
      return { garmentId: garment.id, gap, cost, kind: matched };
    })
    .sort((a, b) => a.cost - b.cost || (a.garmentId < b.garmentId ? -1 : 1))
    .slice(0, PER_SLOT);
}

/** How far a garment is from a piece of the look, leaving out its category. */
export function pieceGap(piece: LookPiece, garment: LookPiece): number {
  const colour = colourGap(piece.colors, garment.colors);
  const pattern = piece.pattern === garment.pattern ? 0 : PATTERN_COST;
  // A split dress is compared with a top or a bottom, whose warmth means something else.
  const sameSlot = CATEGORY_INFO[piece.category].slot === CATEGORY_INFO[garment.category].slot;
  const warmth = sameSlot ? Math.abs(cloOf(piece) - cloOf(garment)) * WARMTH_WEIGHT : 0;
  return colour * COLOUR_WEIGHT + pattern + warmth;
}

function labsOf(colors: LookPiece['colors']): Lab[] {
  const labs: Lab[] = [];
  for (const { hex, share } of colors) {
    const colour = toOklch(hex);
    if (!colour || !(share > 0)) continue;
    const angle = (colour.h * Math.PI) / 180;
    labs.push({ l: colour.l, a: colour.c * Math.cos(angle), b: colour.c * Math.sin(angle), share });
  }
  return labs;
}

/** For each colour of `from`, by its share, the distance to the nearest colour of `to`. */
function directedGap(from: readonly Lab[], to: readonly Lab[]): number {
  let total = 0;
  let sum = 0;
  for (const colour of from) {
    let nearest = Infinity;
    for (const other of to) {
      nearest = Math.min(nearest, Math.hypot(colour.l - other.l, colour.a - other.a, colour.b - other.b));
    }
    sum += nearest * colour.share;
    total += colour.share;
  }
  return sum / total;
}

/** Distance between two sets of colours in OKLab, both ways. 0 is the same. */
export function colourGap(a: LookPiece['colors'], b: LookPiece['colors']): number {
  const from = labsOf(a);
  const to = labsOf(b);
  if (from.length === 0 || to.length === 0) return UNKNOWN_COLOUR;
  return (directedGap(from, to) + directedGap(to, from)) / 2;
}

/** The `limit` cheapest picks of one candidate per need. Costs add up, so this is exact. */
function bestCombos(needs: readonly Need[], limit: number): number[][] {
  let beam: { picks: number[]; cost: number }[] = [{ picks: [], cost: 0 }];
  for (const { candidates } of needs) {
    const next: { picks: number[]; cost: number }[] = [];
    for (const partial of beam) {
      candidates.forEach(({ cost }, index) => next.push({ picks: [...partial.picks, index], cost: partial.cost + cost }));
    }
    next.sort((a, b) => a.cost - b.cost || compare(a.picks, b.picks));
    beam = next.slice(0, Math.max(1, limit));
  }
  return beam.map(({ picks }) => picks);
}

function compare(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return 0;
}

/** Another category, or half of a dress, is never quite the same. */
const closenessOf = ({ gap, kind }: Candidate): number => Math.exp(-gap / 2) * (kind === 'same' ? 1 : 0.7);

function build(
  pieces: number,
  fixed: readonly Fixed[],
  needs: readonly Need[],
  picks: readonly number[],
  missing: readonly { piece: number }[],
): StolenOutfit {
  const bySlot = new Map<Slot, string>();
  const matches: PieceMatch[] = [];
  for (const { slot, garmentId, piece } of fixed) {
    bySlot.set(slot, garmentId);
    if (piece !== null) matches.push({ piece, garmentId, kind: 'locked', closeness: 1 });
  }
  needs.forEach(({ slot, piece, candidates }, index) => {
    const candidate = candidates[picks[index]!]!;
    bySlot.set(slot, candidate.garmentId);
    matches.push({ piece, garmentId: candidate.garmentId, kind: candidate.kind, closeness: closenessOf(candidate) });
  });
  for (const { piece } of missing) matches.push({ piece, garmentId: null, kind: 'missing', closeness: 0 });
  matches.sort((a, b) => a.piece - b.piece);

  // A split dress counts once, by the average of its halves.
  const perPiece = new Map<number, number[]>();
  for (const { piece, closeness } of matches) perPiece.set(piece, [...(perPiece.get(piece) ?? []), closeness]);
  let total = 0;
  for (const values of perPiece.values()) total += values.reduce((sum, value) => sum + value, 0) / values.length;

  return {
    items: OUTFIT_SLOTS.filter((slot) => bySlot.has(slot)).map((slot) => ({ slot, garmentId: bySlot.get(slot)! })),
    matches,
    closeness: pieces === 0 ? 0 : total / perPiece.size,
  };
}
