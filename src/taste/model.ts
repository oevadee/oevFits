import type { Garment } from '@/wardrobe/types';

import { describe, featuresOf, ownFeatures, pairFeatures, visibleOf, wholeFeatures, type Feature } from './features';

/** One outfit the owner said something about. */
export type Example = {
  features: Feature[];
  /** 0 disliked .. 1 liked. Ratings are in between. */
  label: number;
  /** How much it counts, newer and clearer is more. */
  weight: number;
  /** A clear yes or no, not only passed over. */
  strong: boolean;
};

export type TasteModel = {
  /** Per feature: positive is liked, negative disliked. Features never seen are 0. */
  weights: ReadonlyMap<Feature, number>;
  /** Per feature, how many liked outfits had it. */
  liked: ReadonlyMap<Feature, number>;
  /** 0..MAX_TRUST: how much the model counts in the score. Grows with history. */
  trust: number;
  /** Clear yes or no answers it learned from. */
  answers: number;
};

export const EMPTY_MODEL: TasteModel = Object.freeze({ weights: new Map(), liked: new Map(), trust: 0, answers: 0 });

/** Strength of the pull towards 0. Higher needs more evidence before a feature counts. */
const L2 = 1;
const ITERATIONS = 250;
export const MAX_TRUST = 0.8;
/** Answers it takes to be trusted half of MAX_TRUST. */
const HALF_TRUST = 20;

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));

/**
 * A logistic model with soft labels, fitted by gradient descent. A few hundred outfits with some
 * thirty features each take a few milliseconds. `from` warm-starts it, for the replay.
 */
export function train(examples: readonly Example[], from?: TasteModel, iterations = ITERATIONS): TasteModel {
  const usable = examples.filter(({ features, weight }) => features.length > 0 && weight > 0);
  if (usable.length === 0) return EMPTY_MODEL;
  // Features as numbers, for speed.
  const index = new Map<Feature, number>();
  const rows = usable.map(({ features }) =>
    features.map((feature) => {
      let i = index.get(feature);
      if (i === undefined) index.set(feature, (i = index.size));
      return i;
    }),
  );
  const theta = new Float64Array(index.size);
  if (from) for (const [feature, i] of index) theta[i] = from.weights.get(feature) ?? 0;
  let bias = 0;
  const total = usable.reduce((sum, { weight }) => sum + weight, 0);
  const longest = rows.reduce((most, row) => Math.max(most, row.length), 1);
  // Small enough to never overshoot, with every feature of the longest outfit moving at once.
  const rate = 4 / (longest + 1);
  const gradient = new Float64Array(index.size);
  for (let step = 0; step < iterations; step++) {
    gradient.fill(0);
    let biasGradient = 0;
    for (let n = 0; n < rows.length; n++) {
      const row = rows[n]!;
      const { label, weight } = usable[n]!;
      let z = bias;
      for (const i of row) z += theta[i]!;
      const error = (weight * (sigmoid(z) - label)) / total;
      biasGradient += error;
      for (const i of row) gradient[i] = gradient[i]! + error;
    }
    bias -= rate * biasGradient;
    for (let i = 0; i < theta.length; i++) theta[i] = theta[i]! - rate * (gradient[i]! + (L2 / total) * theta[i]!);
  }

  const weights = new Map<Feature, number>();
  for (const [feature, i] of index) weights.set(feature, theta[i]!);
  const liked = new Map<Feature, number>();
  for (const { features, label, strong } of usable) {
    if (!strong || label < 0.6) continue;
    for (const feature of features) liked.set(feature, (liked.get(feature) ?? 0) + 1);
  }
  const answers = usable.filter(({ strong }) => strong).length;
  return { weights, liked, trust: (MAX_TRUST * answers) / (answers + HALF_TRUST), answers };
}

/** 0..1, 0.5 when nothing is known. The bias is left out: only how outfits differ matters. */
export function predict({ weights }: TasteModel, features: readonly Feature[]): number {
  let z = 0;
  for (const feature of features) z += weights.get(feature) ?? 0;
  return sigmoid(z);
}

/**
 * What the model adds to an outfit's taste score, -0.4..0.4. 0 for a new account, so that it behaves
 * as before until there is history to learn from.
 */
export function styleOf(model: TasteModel): Style | null {
  if (model.trust === 0) return null;
  let style = styles.get(model);
  if (!style) styles.set(model, (style = makeStyle(model)));
  return style;
}

type Style = (garments: readonly Garment[]) => number;
/** One per model, so what it worked out lasts while the model does. */
const styles = new WeakMap<TasteModel, Style>();

function makeStyle({ weights, trust }: TasteModel): Style {
  const sum = (features: readonly Feature[]) => features.reduce((total, feature) => total + (weights.get(feature) ?? 0), 0);
  // Called thousands of times a day, with the same garments again and again, so the parts are kept.
  const own = new WeakMap<Garment, number>();
  const pairs = new WeakMap<Garment, WeakMap<Garment, number>>();
  const ownOf = (garment: Garment) => {
    let value = own.get(garment);
    if (value === undefined) own.set(garment, (value = sum(ownFeatures(garment))));
    return value;
  };
  const pairOf = (a: Garment, b: Garment) => {
    let withA = pairs.get(a);
    if (!withA) pairs.set(a, (withA = new WeakMap()));
    let value = withA.get(b);
    if (value === undefined) withA.set(b, (value = sum(pairFeatures(a, b))));
    return value;
  };
  return (garments) => {
    const visible = visibleOf(garments);
    let z = sum(wholeFeatures(visible));
    for (let i = 0; i < visible.length; i++) {
      z += ownOf(visible[i]!);
      for (let j = i + 1; j < visible.length; j++) z += pairOf(visible[i]!, visible[j]!);
    }
    return trust * (sigmoid(z) - 0.5);
  };
}

/** Below this weight a feature is not worth mentioning. */
const NOTABLE = 0.5;
/** Liked outfits it takes before a feature is called a habit. */
const MIN_LIKED = 3;

/** The strongest liked feature of an outfit, as in "navy with beige". Null when nothing stands out. */
export function whyOf(model: TasteModel, garments: readonly Garment[]): string | null {
  if (model.trust === 0) return null;
  let best: { words: string; weight: number } | null = null;
  for (const feature of new Set(featuresOf(garments))) {
    const weight = model.weights.get(feature) ?? 0;
    if (weight < NOTABLE || (model.liked.get(feature) ?? 0) < MIN_LIKED) continue;
    const words = describe(feature);
    if (words && (!best || weight > best.weight)) best = { words, weight };
  }
  return best ? `you tend to like ${best.words}` : null;
}

/** The strongest habits, liked and disliked, for Settings. */
export function habitsOf(model: TasteModel, count = 3): { likes: string[]; dislikes: string[] } {
  const ranked = [...model.weights].flatMap(([feature, weight]) => {
    const words = describe(feature);
    return words && Math.abs(weight) >= NOTABLE ? [{ words, weight }] : [];
  });
  const likes = ranked.filter(({ weight }) => weight > 0).sort((a, b) => b.weight - a.weight);
  const dislikes = ranked.filter(({ weight }) => weight < 0).sort((a, b) => a.weight - b.weight);
  return { likes: likes.slice(0, count).map(({ words }) => words), dislikes: dislikes.slice(0, count).map(({ words }) => words) };
}
