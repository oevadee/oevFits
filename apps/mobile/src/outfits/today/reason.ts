import { dayNumber, daysBetween, isDetail, targetClo, totalClo } from '@oevfits/core/outfits/engine';
import { phrase } from '@oevfits/core/outfits/today/names';
import type { OutfitHistory, OutfitPlan } from '@oevfits/core/outfits/types';
import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import type { Garment } from '@oevfits/core/wardrobe/types';
import type { DayWeather } from '@oevfits/core/weather/types';


type Facts = {
  plan: Pick<OutfitPlan, 'breakdown' | 'rare'>;
  /** The garments of the outfit. */
  garments: readonly Garment[];
  weather: DayWeather;
  history: OutfitHistory;
  tooLight: boolean;
  /** In clo, learned from how warm past outfits felt. The outfit was made for it. */
  warmthOffset: number;
  /** Its place among the outfits of the day, so that neighbours differ. */
  position: number;
  /** What the learned taste sees in it, as in "you tend to like navy with beige". Goes first. */
  liked?: string | null;
};

/** One sentence on why this outfit: how it fits the weather, and what speaks for it. */
export function reason(facts: Facts): string {
  const first = firstHalf(facts);
  if (facts.tooLight) return `${first}.`;
  // The most notable reason one day, the next one the other day, or none.
  const reasons = notable(facts);
  const second = facts.liked || reasons[(dayNumber(facts.weather.date) + facts.position) % 2];
  return second ? `${first}, and ${second}.` : `${first}.`;
}

function firstHalf({ garments, weather, tooLight, warmthOffset }: Facts): string {
  const value = Math.round(weather.feelsDay);
  const temperature = `${value < 0 ? '\u2212' : ''}${Math.abs(value)} ${Math.abs(value) === 1 ? 'degree' : 'degrees'}`;
  if (tooLight) return `Your warmest clothes, but still light for ${temperature}`;
  // A beanie belongs to a cold day, and makes no outfit too warm.
  const clothes = garments.filter(({ category }) => category !== 'beanie');
  const difference = totalClo(clothes) - targetClo(weather.feelsDay, warmthOffset);
  if (difference < -0.25) return `A little light for ${temperature}`;
  if (difference > 0.2) return `On the warm side for ${temperature}`;
  if (value >= 20) return `Light enough for ${temperature}`;
  return value < 15 ? `Warm enough for ${temperature}` : `Right for ${temperature}`;
}

/** What speaks for the outfit, most notable first. */
function notable({ plan, garments, weather, history }: Facts): string[] {
  const reasons: string[] = [];
  const shoes = garments.find(({ category }) => category === 'shoes');
  if (weather.wet && shoes?.rainOk) reasons.push(`${phrase(shoes)} can take the rain`);

  const clothes = garments.filter((garment) => garment !== shoes && !isDetail(garment));
  const rested = clothes
    .map((garment) => ({ garment, days: daysSinceWorn(garment.id, weather.date, history) }))
    // The layer you notice most comes first when two rested equally long.
    .sort((a, b) => (b.days ?? -1) - (a.days ?? -1) || rankOf(a.garment) - rankOf(b.garment));
  const unworn = plan.rare ? rested.find(({ days }) => days === null) : undefined;
  if (unworn) reasons.push(`you have not worn ${phrase(unworn.garment)} for a long time`);
  const longest = rested[0];
  if (longest?.days != null && longest.days >= 7) {
    reasons.push(`you have not worn ${phrase(longest.garment)} for ${longest.days} days`);
  }
  // Neutral or one colour, with a clear contrast. Anything less is nothing to point out.
  if (plan.breakdown.colour >= 0.95) reasons.push('the colours go well together');
  if (history.worn.length > 0 && rested.every(({ days }) => days === null || days > 2)) {
    reasons.push('it is nothing you wore in the last two days');
  }
  return reasons;
}

const ORDER = ['outer', 'mid', 'dress', 'base', 'bottom'];
const rankOf = ({ category }: Garment) => ORDER.indexOf(CATEGORY_INFO[category].slot);

function daysSinceWorn(id: string, today: string, { worn }: OutfitHistory): number | null {
  const days = worn.filter(({ garmentIds }) => garmentIds.includes(id)).map(({ date }) => daysBetween(date, today));
  return days.length > 0 ? Math.min(...days) : null;
}
