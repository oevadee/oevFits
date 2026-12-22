/**
 * Makes a cutout look as if it was lit evenly: lifts shadows, evens out the light and tidies the
 * edge. It only ever multiplies the colours that are there, so a worn print stays worn. The phone
 * runs the same steps in modules/garment-cutout/ios/StudioLight.swift. Keep the two in step:
 * modules/garment-cutout/tests/studioLight.golden.txt holds results that both must reproduce.
 *
 * How it works: the light is estimated from the fabric alone, on a small copy. Pixels that differ
 * from the fabric in colour or stand out from it in brightness are print, and take the light of the
 * fabric around them. Every pixel is then multiplied by how much its light falls short.
 */

/** Longest side of the copy that the light is estimated on. */
const WORK_SIZE = 300;
/** Keeps logarithms of black pixels finite. */
const FLOOR = 0.03;
/** Blurs, in px of a copy WORK_SIZE long: around a pixel, and across a whole print. */
const NEAR = 2.5;
const WIDE = 11;
const FAR = 15;
/** How far, in log units per channel, a pixel may be from the fabric's colour. Dark pixels vary more. */
const FABRIC_COLOR = 0.25;
const DARK_FABRIC_COLOR = 0.72;
const DARK = 0.18;
/** How much brighter or darker than the fabric around it a pixel may be. */
const FABRIC_LIGHT = 0.34;
/** The light that everything is brought to: brighter than this share of the fabric. */
const TARGET = 0.65;
/**
 * Share of the garment that must be plain fabric before the light is corrected at all, and fully.
 * With less, stripes and photo prints are easily mistaken for shadows.
 */
const PLAIN_LOW = 0.45;
const PLAIN_HIGH = 0.6;
/** Limits of the correction, in log units. */
const MOST_DARKER = -0.32;
const MOST_BRIGHTER = 1.18;
/** The brightest part of the garment is lifted towards this, by at most MOST_EXPOSURE. */
const WHITE = 0.9;
const MOST_EXPOSURE = 1.15;
/** From here up brightness is compressed, so that white fabric keeps its folds. */
const SHOULDER = 0.88;

/** Shape of the edge clean-up: blur in px of a 1200 px cutout, and the blurred alpha that maps to 0 and to 1. */
const EDGE_BLUR = 1.6;
const EDGE_LOW = 0.5;
const EDGE_HIGH = 0.85;

type Plane = Float32Array;
/** Looked up once: these run for every pixel. */
const { exp, floor, round, tanh } = Math;

/** Separable Gaussian blur; outside the image counts as 0, so blur a weight along with the values. */
export function blurred(values: Plane, width: number, height: number, sigma: number): Plane {
  const radius = Math.ceil(sigma * 3);
  const kernel = new Float32Array(radius + 1);
  let sum = 0;
  for (let i = 0; i <= radius; i++) {
    kernel[i] = Math.exp(-(i * i) / (2 * sigma * sigma));
    sum += i === 0 ? kernel[i]! : 2 * kernel[i]!;
  }
  for (let i = 0; i <= radius; i++) kernel[i] = kernel[i]! / sum;

  const across = new Float32Array(values.length);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let total = 0;
      const last = x + radius < width ? radius : width - 1 - x;
      for (let k = x < radius ? -x : -radius; k <= last; k++) {
        total += values[row + x + k]! * kernel[k < 0 ? -k : k]!;
      }
      across[row + x] = total;
    }
  }
  const out = new Float32Array(values.length);
  for (let y = 0; y < height; y++) {
    const last = y + radius < height ? radius : height - 1 - y;
    for (let k = y < radius ? -y : -radius; k <= last; k++) {
      const weight = kernel[k < 0 ? -k : k]!;
      const from = (y + k) * width;
      const to = y * width;
      for (let x = 0; x < width; x++) out[to + x] = out[to + x]! + across[from + x]! * weight;
    }
  }
  return out;
}

/** The value below which `share` of the values lie. */
function quantile(values: number[], share: number): number {
  const sorted = Float32Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]!;
}

const clamp = (value: number, low: number, high: number) => (value < low ? low : value > high ? high : value);

/** Average colour of each block of the image, weighted by alpha, with the alpha itself. */
function shrunk(pixels: Uint8ClampedArray, width: number, height: number) {
  const scale = Math.min(1, WORK_SIZE / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const color = [0, 1, 2].map(() => new Float32Array(w * h));
  const alpha = new Float32Array(w * h);
  const count = new Float32Array(w * h);
  for (let y = 0; y < height; y++) {
    const row = Math.min(h - 1, Math.floor((y * h) / height)) * w;
    for (let x = 0; x < width; x++) {
      const to = row + Math.min(w - 1, Math.floor((x * w) / width));
      const at = (y * width + x) * 4;
      const a = pixels[at + 3]! / 255;
      count[to] = count[to]! + 1;
      alpha[to] = alpha[to]! + a;
      for (let c = 0; c < 3; c++) color[c]![to] = color[c]![to]! + (pixels[at + c]! / 255) * a;
    }
  }
  for (let i = 0; i < w * h; i++) {
    for (let c = 0; c < 3; c++) color[c]![i] = alpha[i]! > 0 ? color[c]![i]! / alpha[i]! : 0;
    alpha[i] = count[i]! > 0 ? alpha[i]! / count[i]! : 0;
  }
  return { w, h, color, alpha };
}

type Gain = { w: number; h: number; /** Log factor for each channel. */ planes: Plane[] };

/** How much brighter each spot must become, per channel. Null when there is hardly any garment. */
function lightGain(pixels: Uint8ClampedArray, width: number, height: number): Gain | null {
  const { w, h, color, alpha } = shrunk(pixels, width, height);
  const size = w * h;
  const inside: number[] = [];
  for (let i = 0; i < size; i++) if (alpha[i]! > 0.98) inside.push(i);
  if (inside.length < 200) return null;

  const logs = color.map((plane) => plane.map((value) => Math.log(value + FLOOR)));
  const light = new Float32Array(size);
  for (let i = 0; i < size; i++) light[i] = (logs[0]![i]! + logs[1]![i]! + logs[2]![i]!) / 3;
  const tint = [0, 1, 2].map((c) => quantile(inside.map((i) => logs[c]![i]! - light[i]!), 0.5));
  const middle = quantile(inside.map((i) => light[i]!), 0.5);

  const fabricColored = new Float32Array(size);
  for (const i of inside) {
    let off = 0;
    for (let c = 0; c < 3; c++) off += (logs[c]![i]! - light[i]! - tint[c]!) ** 2;
    const limit = light[i]! < middle - DARK ? DARK_FABRIC_COLOR : FABRIC_COLOR;
    if (off < limit * limit) fabricColored[i] = 1;
  }

  /** Weighted average of `plane` around each pixel; `weights` blurred the same way. */
  const average = (plane: Plane, weights: Plane, blurredWeights: Plane, sigma: number) => {
    const sums = blurred(plane.map((value, i) => value * weights[i]!), w, h, sigma);
    return sums.map((sum, i) => sum / (blurredWeights[i]! + 1e-6));
  };

  let fabric = fabricColored;
  for (let round = 0; round < 3; round++) {
    const weights = fabric;
    const around = average(light, weights, blurred(weights, w, h, WIDE), WIDE);
    fabric = fabricColored.map((is, i) => (is > 0 && Math.abs(light[i]! - around[i]!) < FABRIC_LIGHT ? 1 : 0));
  }
  // Pixels next to print are a mix of both.
  const weights = new Float32Array(size);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (fabric[i]! > 0 && fabric[i - 1]! > 0 && fabric[i + 1]! > 0 && fabric[i - w]! > 0 && fabric[i + w]! > 0) weights[i] = 1;
    }
  }
  const lit = inside.filter((i) => weights[i]! > 0);

  const trusted = clamp((lit.length / inside.length - PLAIN_LOW) / (PLAIN_HIGH - PLAIN_LOW), 0, 1);

  const near = blurred(weights, w, h, NEAR);
  const far = blurred(weights, w, h, FAR);
  const planes = logs.map((plane) => {
    const close = average(plane, weights, near, NEAR);
    const wide = average(plane, weights, far, FAR);
    const target = trusted > 0 ? quantile(lit.map((i) => close[i]!), TARGET) : 0;
    return close.map((value, i) => {
      const trust = clamp(near[i]! / 0.35, 0, 1);
      return target - (value * trust + wide[i]! * (1 - trust));
    });
  });
  for (let i = 0; i < size; i++) {
    const all = (planes[0]![i]! + planes[1]![i]! + planes[2]![i]!) / 3;
    // Colour casts are measured on the fabric. On print they would only shift its colours.
    const cast = clamp(near[i]! / 0.35, 0, 1);
    for (let c = 0; c < 3; c++) planes[c]![i] = trusted * clamp(all + (planes[c]![i]! - all) * cast, MOST_DARKER, MOST_BRIGHTER);
  }

  const after = inside.map((i) => {
    const [r, g, b] = [0, 1, 2].map((c) => color[c]![i]! * Math.exp(planes[c]![i]!));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  });
  const exposure = Math.log(clamp(WHITE / Math.max(quantile(after, 0.97), 0.01), 1, MOST_EXPOSURE));
  for (const plane of planes) for (let i = 0; i < size; i++) plane[i] = plane[i]! + exposure;
  return { w, h, planes };
}

/** Pulls the edge in by about a pixel and smooths it, and colours it like the garment next to it. */
function cleanEdge(pixels: Uint8ClampedArray, width: number, height: number): void {
  const size = width * height;
  const sigma = Math.max(0.6, (EDGE_BLUR * Math.max(width, height)) / 1200);
  const alpha = new Float32Array(size);
  for (let i = 0; i < size; i++) alpha[i] = pixels[i * 4 + 3]! / 255;
  const soft = blurred(alpha, width, height, sigma);
  // Only what lies well inside the garment is free of background.
  const pure = soft.map((value) => (value > 0.97 ? 1 : 0));
  const pureAround = blurred(pure, width, height, sigma * 2);
  const around = [0, 1, 2].map((c) => {
    const plane = new Float32Array(size);
    for (let i = 0; i < size; i++) plane[i] = pure[i]! * pixels[i * 4 + c]!;
    return blurred(plane, width, height, sigma * 2);
  });
  for (let i = 0; i < size; i++) {
    const t = clamp((soft[i]! - EDGE_LOW) / (EDGE_HIGH - EDGE_LOW), 0, 1);
    pixels[i * 4 + 3] = round(Math.min(alpha[i]!, t * t * (3 - 2 * t)) * 255);
    if (pure[i]! > 0 || pureAround[i]! < 0.02) continue;
    for (let c = 0; c < 3; c++) pixels[i * 4 + c] = round(around[c]![i]! / pureAround[i]!);
  }
}

/** Changes `pixels` (RGBA, not premultiplied) in place. `strength` runs from 0 to 1 and only scales the light. */
export function studioLight(pixels: Uint8ClampedArray, width: number, height: number, strength = 1): void {
  const gain = lightGain(pixels, width, height);
  cleanEdge(pixels, width, height);
  if (!gain) return;
  const { w, h, planes } = gain;
  for (let y = 0; y < height; y++) {
    const v = clamp(((y + 0.5) * h) / height - 0.5, 0, h - 1);
    const y0 = floor(v);
    const y1 = Math.min(h - 1, y0 + 1);
    const fy = v - y0;
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      if (pixels[at + 3] === 0) continue;
      const u = clamp(((x + 0.5) * w) / width - 0.5, 0, w - 1);
      const x0 = floor(u);
      const x1 = Math.min(w - 1, x0 + 1);
      const fx = u - x0;
      for (let c = 0; c < 3; c++) {
        const plane = planes[c]!;
        const top = plane[y0 * w + x0]! * (1 - fx) + plane[y0 * w + x1]! * fx;
        const bottom = plane[y1 * w + x0]! * (1 - fx) + plane[y1 * w + x1]! * fx;
        let value = (pixels[at + c]! / 255) * exp((top * (1 - fy) + bottom * fy) * strength);
        if (value > SHOULDER) value = SHOULDER + (1 - SHOULDER) * tanh((value - SHOULDER) / (1 - SHOULDER));
        pixels[at + c] = round(value * 255);
      }
    }
  }
}
