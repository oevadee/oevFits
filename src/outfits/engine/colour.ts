import type { Garment, GarmentColor } from '@/wardrobe/types';

export type Oklch = { l: number; c: number; h: number };

/** Below this chroma a colour counts as black, white or grey. */
const NEUTRAL_CHROMA = 0.04;
/** A small coloured logo does not make a garment colourful. */
const MIN_ACCENT_SHARE = 0.2;

const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);

/** Null when `hex` is not '#RRGGBB'. */
export function toOklch(hex: string): Oklch | null {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const value = parseInt(hex.slice(1), 16);
  const r = linear((value >> 16) / 255);
  const g = linear(((value >> 8) & 255) / 255);
  const b = linear((value & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    c: Math.hypot(A, B),
    h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360,
  };
}

export const isNeutral = ({ c }: Oklch): boolean => c < NEUTRAL_CHROMA;

/** What the colour rules need to know about a garment. */
export type Tone = {
  /** Hue of its main colour, or null when it is mostly black, white or grey. */
  hue: number | null;
  /** Average lightness, 0..1. Null when its colours are unknown. */
  lightness: number | null;
};

export function toneOf(colors: readonly GarmentColor[]): Tone {
  let total = 0;
  let light = 0;
  let coloured = 0;
  let main: { hue: number; share: number } | null = null;
  for (const { hex, share } of colors) {
    const colour = toOklch(hex);
    if (!colour || !(share > 0)) continue;
    total += share;
    light += colour.l * share;
    if (isNeutral(colour)) continue;
    coloured += share;
    if (!main || share > main.share) main = { hue: colour.h, share };
  }
  if (total === 0) return { hue: null, lightness: null };
  return {
    hue: main && coloured / total >= MIN_ACCENT_SHARE ? main.hue : null,
    lightness: light / total,
  };
}

function hueGap(a: number, b: number): number {
  const gap = Math.abs(a - b) % 360;
  return gap > 180 ? 360 - gap : gap;
}

function pairScore(gap: number): number {
  if (gap <= 30) return 0.85;
  if (gap >= 150) return 0.75;
  return gap >= 90 ? 0.6 : 0.5;
}

/** `visible` are the garments you can see; `top` and `bottom` are the two largest areas. */
export function colourScore(visible: readonly Tone[], top: Tone, bottom: Tone): number {
  let score = 0.9;
  // The worst pair decides: one clash is enough to notice.
  for (let i = 0; i < visible.length; i++) {
    const hue = visible[i]!.hue;
    if (hue === null) continue;
    for (let j = i + 1; j < visible.length; j++) {
      const other = visible[j]!.hue;
      if (other !== null) score = Math.min(score, pairScore(hueGap(hue, other)));
    }
  }
  const contrast =
    top.lightness !== null && bottom.lightness !== null && Math.abs(top.lightness - bottom.lightness) >= 0.25;
  return contrast ? Math.min(1, score + 0.1) : score;
}

/** A closed sweater or hoodie hides the T-shirt. A shirt or a jacket is often open. */
export const hidesBase = (mid: Pick<Garment, 'category'> | null): boolean =>
  mid !== null && (mid.category === 'sweater' || mid.category === 'hoodie');
