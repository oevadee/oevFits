import { WEIGHTS } from '@/outfits/engine/score';

import { examplesOf, type History, type Offer } from './examples';
import { EMPTY_MODEL, styleOf, train, type TasteModel } from './model';

export type Replay = {
  /** Days with a choice among at least four outfits. */
  days: number;
  /** On how many of them the worn outfit was among the top 3: as the app ranked them then, and with the model. */
  before: number;
  after: number;
};

/** Fewer steps per day, as each day starts from the day before. */
const STEPS_PER_DAY = 60;

/**
 * Goes through the history day by day, learning only from the days before, and checks whether the
 * model would have put the outfit that was worn among the top 3 of those offered that day.
 */
export function replay(history: History): Replay {
  const byDate = new Map<string, Offer[]>();
  for (const offer of history.offers) {
    const day = byDate.get(offer.date);
    if (day) day.push(offer);
    else byDate.set(offer.date, [offer]);
  }
  const dates = [...byDate.keys()].sort();
  const result: Replay = { days: 0, before: 0, after: 0 };
  let model: TasteModel = EMPTY_MODEL;
  for (const [i, date] of dates.entries()) {
    const offers = byDate.get(date)!;
    const chosen = offers.find(({ outcome }) => outcome === 'chosen');
    const known = offers.filter(({ garmentIds }) => garmentIds.some((id) => history.garments.has(id)));
    if (chosen && known.length >= 4 && i > 0) {
      const past = history.offers.filter((offer) => offer.date < date);
      model = train(examplesOf({ ...history, offers: past }, date), model, STEPS_PER_DAY);
      const style = styleOf(model);
      const adjusted = (offer: Offer) => {
        if (!style) return offer.score;
        const garments = offer.garmentIds.flatMap((id) => history.garments.get(id) ?? []);
        const taste = Math.min(1, Math.max(0, offer.taste + style(garments)));
        return offer.score + WEIGHTS.taste * (taste - offer.taste);
      };
      const top3 = (score: (offer: Offer) => number) =>
        [...known].sort((a, b) => score(b) - score(a)).slice(0, 3).includes(chosen);
      result.days += 1;
      if (top3(({ score }) => score)) result.before += 1;
      if (top3(adjusted)) result.after += 1;
    }
  }
  return result;
}
