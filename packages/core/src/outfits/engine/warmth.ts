import type { Category, Garment } from '../../wardrobe/types';

/** Insulation in clo for warmth 1 to 5. A whole winter outfit comes to about 1.5 to 2. */
const CLO: Record<Category, readonly [number, number, number, number, number]> = {
  tshirt: [0.08, 0.1, 0.13, 0.16, 0.2],
  top: [0.06, 0.09, 0.12, 0.16, 0.2],
  shirt: [0.15, 0.2, 0.25, 0.3, 0.36],
  sweater: [0.2, 0.26, 0.32, 0.4, 0.5],
  hoodie: [0.22, 0.27, 0.33, 0.4, 0.48],
  cardigan: [0.18, 0.24, 0.3, 0.38, 0.46],
  jacket: [0.25, 0.4, 0.6, 0.9, 1.2],
  coat: [0.35, 0.5, 0.7, 1, 1.3],
  // A dress is the top and the bottom in one.
  dress: [0.14, 0.2, 0.28, 0.38, 0.5],
  pants: [0.15, 0.19, 0.24, 0.3, 0.38],
  shorts: [0.06, 0.08, 0.1, 0.12, 0.15],
  skirt: [0.06, 0.09, 0.12, 0.16, 0.2],
  socks: [0.02, 0.03, 0.04, 0.05, 0.06],
  tights: [0.03, 0.06, 0.09, 0.12, 0.15],
  shoes: [0.04, 0.06, 0.08, 0.1, 0.14],
  heels: [0.02, 0.03, 0.05, 0.07, 0.09],
  flats: [0.02, 0.03, 0.04, 0.06, 0.08],
  boots: [0.06, 0.08, 0.11, 0.14, 0.18],
  hat: [0.01, 0.02, 0.02, 0.03, 0.03],
  beanie: [0.03, 0.04, 0.05, 0.05, 0.06],
  // Carried, not worn.
  handbag: [0, 0, 0, 0, 0],
};

/** An outfit may be this much lighter or warmer than the day asks for. */
export const MAX_UNDER = 0.6;
export const MAX_OVER = 0.3;
/** When nothing fits, how far from the warmest (or lightest) possible outfit is still fine. */
export const NEAR_LIMIT = 0.15;

export function cloOf({ category, warmth }: Pick<Garment, 'category' | 'warmth'>): number {
  return CLO[category][(warmth - 1) as 0 | 1 | 2 | 3 | 4];
}

export function totalClo(garments: readonly Pick<Garment, 'category' | 'warmth'>[]): number {
  return garments.reduce((sum, garment) => sum + cloOf(garment), 0);
}

export function targetClo(feelsDay: number, warmthOffset = 0): number {
  return Math.min(2.5, Math.max(0.25, (33 - feelsDay) / 13.5 - 0.6)) + warmthOffset;
}


/** An outfit that stays this close to the target without a layer does not need it. */
const ENOUGH = 0.05;
export const isEnough = (clo: number, target: number): boolean => clo >= target - ENOUGH - 1e-9;
