import type { GarmentColor } from '../types';

/**
 * The main colours of a garment cutout: a line-by-line port of the iPhone's
 * modules/garment-cutout/ios/ColorExtraction.swift, so a piece added on the web gets the same colours
 * as on the phone. Keep the two in step. Plain TypeScript with no React Native, for the web app too.
 * The phone samples the cutout at most 128 px long (`COLOR_SAMPLE_SIZE`) and asks for 3 colours.
 */

export const COLOR_SAMPLE_SIZE = 128;
export const MAX_COLORS = 3;

/** A colour in OKLab, where distance is close to how different two colours look. */
type Lab = { l: number; a: number; b: number };
type Cluster = { center: Lab; count: number };

/** Masks are soft at the edge, where the background shines through. */
const OPAQUE = 250;
const SEEDS = 8;
const ITERATIONS = 16;
/** Clusters closer than this look like one colour in different light. */
const SAME_COLOR = 0.08;
const MIN_SHARE = 0.08;

/** Folds and shadows change lightness far more than hue, so lightness counts for less. */
function distance(one: Lab, other: Lab): number {
  const dl = (one.l - other.l) * 0.4;
  const da = one.a - other.a;
  const db = one.b - other.b;
  return Math.sqrt(dl * dl + da * da + db * db);
}

/**
 * `pixels` is RGBA, 4 bytes per pixel without row padding (as canvas ImageData gives it). Largest
 * share first; shares add up to 1. The same pixels always give the same answer.
 */
export function extractColors(pixels: ArrayLike<number>, width: number, height: number, maxColors = MAX_COLORS): GarmentColor[] {
  if (width <= 0 || height <= 0 || maxColors <= 0 || pixels.length < width * height * 4) return [];
  let colors = opaqueColors(pixels, width, height, true);
  // Nothing but edges, e.g. a thin strap.
  if (colors.length === 0) colors = opaqueColors(pixels, width, height, false);
  if (colors.length === 0) return [];

  const total = colors.length;
  const clusters = merged(clustered(colors))
    .filter((cluster) => cluster.count / total >= MIN_SHARE)
    .sort(byLarger)
    .slice(0, maxColors);
  const kept = clusters.reduce((sum, cluster) => sum + cluster.count, 0);
  return clusters.map((cluster) => ({ hex: hexOf(cluster.center), share: cluster.count / kept }));
}

const LINEAR = Array.from({ length: 256 }, (_, value) => linearized(value / 255));

function opaqueColors(pixels: ArrayLike<number>, width: number, height: number, skippingEdges: boolean): Lab[] {
  const colors: Lab[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      if (pixels[offset + 3]! < OPAQUE) continue;
      if (skippingEdges) {
        if (x > 0 && pixels[offset - 1]! < OPAQUE) continue;
        if (x < width - 1 && pixels[offset + 7]! < OPAQUE) continue;
        if (y > 0 && pixels[offset + 3 - width * 4]! < OPAQUE) continue;
        if (y < height - 1 && pixels[offset + 3 + width * 4]! < OPAQUE) continue;
      }
      colors.push(lab(LINEAR[pixels[offset]!]!, LINEAR[pixels[offset + 1]!]!, LINEAR[pixels[offset + 2]!]!));
    }
  }
  return colors;
}

/** K-means. The seeds are chosen by distance instead of at random, which keeps it deterministic. */
function clustered(colors: Lab[]): Cluster[] {
  let centers = [mean(colors)];
  const nearest = colors.map((color) => distance(color, centers[0]!));

  while (centers.length < SEEDS) {
    let farthest = 0;
    for (let index = 0; index < nearest.length; index++) if (nearest[index]! > nearest[farthest]!) farthest = index;
    if (nearest[farthest]! < SAME_COLOR / 2) break;
    const center = colors[farthest]!;
    centers.push(center);
    for (let index = 0; index < colors.length; index++) nearest[index] = Math.min(nearest[index]!, distance(colors[index]!, center));
  }

  let clusters: Cluster[] = [];
  for (let round = 0; round < ITERATIONS; round++) {
    const sums = centers.map(() => ({ l: 0, a: 0, b: 0 }));
    const counts = centers.map(() => 0);
    for (const color of colors) {
      let best = 0;
      let bestDistance = Infinity;
      for (let index = 0; index < centers.length; index++) {
        const d = distance(color, centers[index]!);
        if (d < bestDistance) {
          bestDistance = d;
          best = index;
        }
      }
      sums[best]!.l += color.l;
      sums[best]!.a += color.a;
      sums[best]!.b += color.b;
      counts[best]!++;
    }
    clusters = [];
    for (let index = 0; index < centers.length; index++) {
      const count = counts[index]!;
      if (count === 0) continue;
      const sum = sums[index]!;
      clusters.push({ center: { l: sum.l / count, a: sum.a / count, b: sum.b / count }, count });
    }
    centers = clusters.map((cluster) => cluster.center);
  }
  return clusters;
}

/** Joins the two closest clusters until all that are left look different. */
function merged(input: Cluster[]): Cluster[] {
  const clusters = [...input];
  while (clusters.length > 1) {
    let first = 0;
    let second = 1;
    let closest = Infinity;
    for (let i = 0; i < clusters.length - 1; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const d = distance(clusters[i]!.center, clusters[j]!.center);
        if (d < closest) {
          closest = d;
          first = i;
          second = j;
        }
      }
    }
    if (closest >= SAME_COLOR) break;
    const one = clusters[first]!;
    const [other] = clusters.splice(second, 1) as [Cluster];
    const count = one.count + other.count;
    const weight = other.count / count;
    clusters[first] = {
      center: {
        l: one.center.l + (other.center.l - one.center.l) * weight,
        a: one.center.a + (other.center.a - one.center.a) * weight,
        b: one.center.b + (other.center.b - one.center.b) * weight,
      },
      count,
    };
  }
  return clusters;
}

/** Equal counts fall back to the darker colour, so that the order never varies. */
function byLarger(one: Cluster, other: Cluster): number {
  if (one.count !== other.count) return other.count - one.count;
  return one.center.l - other.center.l;
}

function mean(colors: Lab[]): Lab {
  const sum = { l: 0, a: 0, b: 0 };
  for (const color of colors) {
    sum.l += color.l;
    sum.a += color.a;
    sum.b += color.b;
  }
  return { l: sum.l / colors.length, a: sum.a / colors.length, b: sum.b / colors.length };
}

// Conversions from https://bottosson.github.io/posts/oklab/

function lab(red: number, green: number, blue: number): Lab {
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

function hexOf(color: Lab): string {
  const lRoot = color.l + 0.3963377774 * color.a + 0.2158037573 * color.b;
  const mRoot = color.l - 0.1055613458 * color.a - 0.0638541728 * color.b;
  const sRoot = color.l - 0.0894841775 * color.a - 1.291485548 * color.b;
  const l = lRoot ** 3;
  const m = mRoot ** 3;
  const s = sRoot ** 3;
  const red = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const green = 2.6097574011 * m - 1.2684380046 * l - 0.3413193965 * s;
  const blue = 1.707614701 * s - 0.0041960863 * l - 0.7034186147 * m;
  return `#${[red, green, blue].map((value) => encoded(value).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

function linearized(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function encoded(linear: number): number {
  const value = linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055;
  // Swift's .rounded() rounds halves away from zero; Math.round rounds them up. Both are >= 0 here.
  return Math.round(Math.min(1, Math.max(0, value)) * 255);
}
