import type { Garment } from '@/wardrobe/types';

import type { ScoreBreakdown } from '../types';
import { colourScore, hidesBase, toneOf, type Tone } from './colour';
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
    freshness: facts.daysSinceWorn === null ? 1 : 1 - Math.exp(-Math.max(0, facts.daysSinceWorn) / 7),
    busy: pattern !== 'solid' && pattern !== 'embroidery',
    rare: facts.rare,
  };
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
  const baseHidden = hidesBase(mid?.garment ?? null);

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
