import type { Garment } from '@/wardrobe/types';

import { featuresOf } from './features';
import type { Example } from './model';

/** An outfit that was offered on a day, as stored. */
export type Offer = {
  id: string;
  date: string;
  outcome: 'shown' | 'chosen' | 'rejected';
  garmentIds: string[];
  /** The engine's score when it was offered, 0..1. */
  score: number;
  /** The taste part of that score, 0..1. */
  taste: number;
};

export type History = {
  offers: Offer[];
  /** Per chosen outfit that was rated, its value 0..1. */
  ratings: ReadonlyMap<string, number>;
  /** Every garment there is, whatever its status. Deleted ones are missing. */
  garments: ReadonlyMap<string, Garment>;
};

const HALF_LIFE_DAYS = 120;
const RATED_WEIGHT = 1.5;
/** Offered and passed over while another was worn: a weak no. */
const PASSED_WEIGHT = 0.3;

const dayOf = (date: string): number => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/**
 * What the owner said, outfit by outfit: worn is yes, rated is graded, "Not for me" is no, and
 * passed over on a day with something else worn is a weak no. Days without a choice say nothing.
 * Newer days count more.
 */
export function examplesOf({ offers, ratings, garments }: History, newest?: string): Example[] {
  const chosenDays = new Set(offers.filter(({ outcome }) => outcome === 'chosen').map(({ date }) => date));
  const last = newest ?? offers.reduce((max, { date }) => (date > max ? date : max), '');
  const examples: Example[] = [];
  for (const offer of offers) {
    const worn = offer.garmentIds.flatMap((id) => garments.get(id) ?? []);
    if (worn.length < 2) continue;
    const age = Math.max(0, dayOf(last) - dayOf(offer.date));
    const recency = 0.5 ** (age / HALF_LIFE_DAYS);
    const features = featuresOf(worn);
    if (offer.outcome === 'chosen') {
      const rating = ratings.get(offer.id);
      examples.push({
        features, label: rating ?? 1, weight: (rating === undefined ? 1 : RATED_WEIGHT) * recency, strong: true,
      });
    } else if (offer.outcome === 'rejected') {
      examples.push({ features, label: 0, weight: recency, strong: true });
    } else if (chosenDays.has(offer.date)) {
      examples.push({ features, label: 0, weight: PASSED_WEIGHT * recency, strong: false });
    }
  }
  return examples;
}
