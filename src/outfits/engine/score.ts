import type { Garment } from '@/wardrobe/types';

import type { ScoreBreakdown } from '../types';
import { colourScore, toneOf, type Tone } from './colour';
import { coversBase } from './look';
import { cloOf } from './warmth';

export const WEIGHTS: ScoreBreakdown = {
  warmth: 0.35, taste: 0.3, colour: 0.2, freshness: 0.1, pattern: 0.05,
};
export const UNKNOWN_TASTE = 0.6;

/** A garment with everything the score needs, worked out once. */
export type Piece = {
  garment: Garment;
  clo: number;
  inSeason: boolean;
  tone: Tone;
  taste: number;
  freshness: number;
  busy: boolean;
  /** Not worn for long, while other clothes were. */
  rare: boolean;
};

export type Combo = {
  base: Piece;
  mid: Piece | null;
  outer: Piece | null;
  bottom: Piece;
  shoes: Piece | null;
  head: Piece | null;
  socks: Piece | null;
};

export function toPiece(
  garment: Garment,
  facts: { inSeason: boolean; taste: number | undefined; daysSinceWorn: number | null; rare: boolean },
): Piece {
  const { pattern } = garment;
  return {
    garment,
    clo: cloOf(garment),
    inSeason: facts.inSeason,
    tone: toneOf(garment.colors),
    taste: facts.taste ?? UNKNOWN_TASTE,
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

export function breakdownOf(combo: Combo, target: number): ScoreBreakdown {
  const { base, mid, outer, bottom, shoes, head, socks } = combo;
  const visible: Tone[] = [bottom.tone];
  let clo = 0;
  let taste = 0;
  let pieces = 0;
  let freshness = 0;
  let fresh = 0;
  let busy = 0;
  const baseHidden = mid !== null && coversBase(mid.garment.category);

  const add = (piece: Piece | null) => {
    if (!piece) return;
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
    if (piece !== bottom) visible.push(piece.tone);
  };
  add(base);
  add(mid);
  add(outer);
  add(bottom);
  add(shoes);
  add(head);
  add(socks);

  return {
    warmth: warmthScore(clo, target),
    taste: taste / pieces,
    colour: colourScore(visible, (outer ?? mid ?? base).tone, bottom.tone),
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
