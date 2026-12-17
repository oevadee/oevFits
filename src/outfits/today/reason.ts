import { CATEGORY_INFO } from '@/wardrobe/categories';
import type { Garment } from '@/wardrobe/types';
import type { DayWeather } from '@/weather/types';

import { daysBetween, isDetail, targetClo, totalClo } from '../engine';
import type { OutfitHistory, OutfitPlan } from '../types';
import { phrase } from './names';

type Facts = {
  plan: Pick<OutfitPlan, 'breakdown' | 'rare'>;
  /** The garments of the outfit. */
  garments: readonly Garment[];
  weather: DayWeather;
  history: OutfitHistory;
  tooLight: boolean;
};

/** One sentence on why this outfit: how it fits the weather, and what speaks for it. */
export function reason(facts: Facts): string {
  const second = secondHalf(facts);
  return second ? `${firstHalf(facts)}, and ${second}.` : `${firstHalf(facts)}.`;
}

function firstHalf({ garments, weather, tooLight }: Facts): string {
  const value = Math.round(weather.feelsDay);
  const temperature = `${value < 0 ? '\u2212' : ''}${Math.abs(value)} ${Math.abs(value) === 1 ? 'degree' : 'degrees'}`;
  if (tooLight) return `One of your warmest for ${temperature}`;
  const difference = totalClo(garments) - targetClo(weather.feelsDay);
  if (difference < -0.4) return `A little light for ${temperature}`;
  if (difference > 0.2) return `On the warm side for ${temperature}`;
  if (value >= 20) return `Light enough for ${temperature}`;
  return value < 15 ? `Warm enough for ${temperature}` : `Right for ${temperature}`;
}

function secondHalf({ plan, garments, weather, history }: Facts): string | null {
  const shoes = garments.find(({ category }) => category === 'shoes');
  if (weather.wet && shoes?.rainOk) return `${phrase(shoes)} can take the rain`;

  const rested = garments
    .filter((garment) => garment !== shoes && !isDetail(garment))
    .map((garment) => ({ garment, days: daysSinceWorn(garment.id, weather.date, history) }))
    // The layer you notice most comes first when two rested equally long.
    .sort((a, b) => (b.days ?? -1) - (a.days ?? -1) || rankOf(a.garment) - rankOf(b.garment));
  const unworn = plan.rare ? rested.find(({ days }) => days === null) : undefined;
  if (unworn) return `you have not worn ${phrase(unworn.garment)} for a long time`;
  const longest = rested[0];
  if (longest?.days != null && longest.days >= 7) {
    return `you have not worn ${phrase(longest.garment)} for ${longest.days} days`;
  }
  return plan.breakdown.colour >= 0.9 ? 'the colours go well together' : null;
}

const ORDER = ['outer', 'mid', 'base', 'bottom'];
const rankOf = ({ category }: Garment) => ORDER.indexOf(CATEGORY_INFO[category].slot);

function daysSinceWorn(id: string, today: string, { worn }: OutfitHistory): number | null {
  const days = worn.filter(({ garmentIds }) => garmentIds.includes(id)).map(({ date }) => daysBetween(date, today));
  return days.length > 0 ? Math.min(...days) : null;
}
