import type { Garment } from '../../wardrobe/types';

import type { ScoreBreakdown, Style } from '../types';
import { colourScore, toneOf, type Tone } from './colour';
import { coversBase } from './look';
import { cloOf } from './warmth';

export const WEIGHTS: ScoreBreakdown = {
  warmth: 0.35, taste: 0.3, colour: 0.2, freshness: 0.1, pattern: 0.05,
};
export const UNKNOWN_TASTE = 0.6;
/** How much liking garments together counts, next to liking each of them. */
const PAIR_SHARE = 0.3;

/** A garment with everything the score needs, worked out once. */
export type Piece = {
  garment: Garment;
  clo: number;
  inSeason: boolean;
  tone: Tone;
  taste: number;
  /** Liking together with other garments, by their id. Null when nothing is known. */
  pairs: ReadonlyMap<string, number> | null;
  freshness: number;
  busy: boolean;
  /** Not worn for long, while other clothes were. */
  rare: boolean;
  /** Locked in by the owner: the only one of its slot today. */
  locked?: boolean;
};

/** A base and a bottom, or a dress in place of both. */
export type Combo = {
  base: Piece | null;
  dress: Piece | null;
  mid: Piece | null;
  outer: Piece | null;
  bottom: Piece | null;
  shoes: Piece | null;
  head: Piece | null;
  socks: Piece | null;
  bag: Piece | null;
};

/** What the outfit stands on: its base, or its dress. */
export const bodyOf = ({ base, dress }: Combo): Piece => (base ?? dress)!;
/** What is worn below the waist: the bottom, or the dress. */
export const legsOf = ({ bottom, dress }: Combo): Piece => (bottom ?? dress)!;

export function toPiece(
  garment: Garment,
  facts: {
    inSeason: boolean;
    taste: number | undefined;
    pairs: ReadonlyMap<string, number> | undefined;
    daysSinceWorn: number | null;
    rare: boolean;
  },
): Piece {
  const { pattern } = garment;
  return {
    garment,
    clo: cloOf(garment),
    inSeason: facts.inSeason,
    tone: toneOf(garment.colors),
    taste: facts.taste ?? UNKNOWN_TASTE,
    pairs: facts.pairs ?? null,
    freshness: freshnessAfter(facts.daysSinceWorn),
    busy: pattern !== 'solid' && pattern !== 'embroidery',
    rare: facts.rare,
  };
}

function freshnessAfter(days: number | null): number {
  if (days === null) return 1;
  // People still remember the last two days.
  if (days <= 2) return Math.max(0, days - 1) * 0.1;
  return 1 - Math.exp(-days / 7);
}

export const warmthScore = (clo: number, target: number): number => Math.exp(-(((clo - target) / 0.35) ** 2));

export function breakdownOf(combo: Combo, target: number, style?: Style | null): ScoreBreakdown {
  const { base, dress, mid, outer, bottom, shoes, head, socks, bag } = combo;
  const legs = legsOf(combo);
  const visible: Tone[] = [legs.tone];
  const paired: Piece[] = [];
  let liking = 0;
  let likings = 0;
  let clo = 0;
  let taste = 0;
  let pieces = 0;
  let freshness = 0;
  let fresh = 0;
  let busy = 0;
  const baseHidden = mid !== null && coversBase(mid.garment.category);

  const worn: Garment[] = [];
  const add = (piece: Piece | null) => {
    if (!piece) return;
    worn.push(piece.garment);
    clo += piece.clo;
    taste += piece.taste;
    pieces += 1;
    // Shoes are worn again and again, and nobody minds.
    if (piece !== shoes) {
      freshness += piece.freshness;
      fresh += 1;
    }
    if (piece === base && baseHidden) return;
    if (piece.busy) busy += 1;
    if (piece !== legs) visible.push(piece.tone);
    if (!piece.pairs) return;
    for (const other of paired) {
      const together = piece.pairs.get(other.garment.id);
      if (together === undefined) continue;
      liking += together;
      likings += 1;
    }
    paired.push(piece);
  };
  add(base);
  add(dress);
  add(mid);
  add(outer);
  add(bottom);
  add(shoes);
  add(head);
  add(socks);
  add(bag);

  const each = taste / pieces;
  const byGarment = likings > 0 ? (1 - PAIR_SHARE) * each + PAIR_SHARE * (liking / likings) : each;
  return {
    warmth: warmthScore(clo, target),
    taste: style ? Math.min(1, Math.max(0, byGarment + style(worn))) : byGarment,
    // A dress on its own is one colour from top to bottom, which is no clash.
    colour: colourScore(visible, (outer ?? mid ?? bodyOf(combo)).tone, legs.tone),
    freshness: freshness / fresh,
    pattern: busy >= 2 ? 0.3 : 1,
  };
}

export function weighted(parts: ScoreBreakdown): number {
  return (
    parts.warmth * WEIGHTS.warmth +
    parts.taste * WEIGHTS.taste +
    parts.colour * WEIGHTS.colour +
    parts.freshness * WEIGHTS.freshness +
    parts.pattern * WEIGHTS.pattern
  );
}
