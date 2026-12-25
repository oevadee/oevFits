import type { Garment } from '../wardrobe/types';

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

/** An example before its age is known: `weight` is what it counts on its own day. */
type Answer = Example & { date: string };

/**
 * What the owner said, outfit by outfit, in the order of `offers`: worn is yes, rated is graded,
 * "Not for me" is no, and passed over on a day with something else worn is a weak no. Days without a
 * choice say nothing. Whether a day had a choice depends on that day alone, so a part of the offers
 * gives the same answers as the whole.
 */
function answersOf({ offers, ratings, garments }: History): Answer[] {
  const chosenDays = new Set(offers.filter(({ outcome }) => outcome === 'chosen').map(({ date }) => date));
  const answers: Answer[] = [];
  for (const offer of offers) {
    const worn = offer.garmentIds.flatMap((id) => garments.get(id) ?? []);
    if (worn.length < 2) continue;
    const { date } = offer;
    if (offer.outcome === 'chosen') {
      const rating = ratings.get(offer.id);
      answers.push({
        date, features: featuresOf(worn), label: rating ?? 1, weight: rating === undefined ? 1 : RATED_WEIGHT, strong: true,
      });
    } else if (offer.outcome === 'rejected') {
      answers.push({ date, features: featuresOf(worn), label: 0, weight: 1, strong: true });
    } else if (chosenDays.has(date)) {
      answers.push({ date, features: featuresOf(worn), label: 0, weight: PASSED_WEIGHT, strong: false });
    }
  }
  return answers;
}

/** Newer days count more. */
const weighed = ({ date, features, label, weight, strong }: Answer, last: string): Example => ({
  features, label, weight: weight * 0.5 ** (Math.max(0, dayOf(last) - dayOf(date)) / HALF_LIFE_DAYS), strong,
});

/** What the owner said, as of `newest`, by default the last day offered. Newer days count more. */
export function examplesOf(history: History, newest?: string): Example[] {
  const last = newest ?? history.offers.reduce((max, { date }) => (date > max ? date : max), '');
  return answersOf(history).map((answer) => weighed(answer, last));
}

/**
 * For the replay: a function that gives, for a date, `examplesOf` the offers before it, as of that
 * date. Each offer is looked at once, so ask for the dates in order, oldest first.
 */
export function examplesOverTime(history: History): (date: string) => Example[] {
  // Stable: offers in date order, as stored, stay in their order.
  const answers = answersOf(history).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  let known = 0;
  return (date) => {
    while (known < answers.length && answers[known]!.date < date) known += 1;
    const examples: Example[] = new Array(known);
    for (let i = 0; i < known; i++) examples[i] = weighed(answers[i]!, date);
    return examples;
  };
}
