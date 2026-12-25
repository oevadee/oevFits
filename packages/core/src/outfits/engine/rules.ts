import { CATEGORY_INFO } from '../../wardrobe/categories';
import type { Category, Garment, Season } from '../../wardrobe/types';
import type { DayWeather } from '../../weather/types';

/** Calendar rules and hard rules. A suggestion never breaks one of these. */

export const dayNumber = (date: string): number => Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);

export function daysBetween(earlier: string, later: string): number {
  return dayNumber(later) - dayNumber(earlier);
}

export function seasonOf(date: string): Season {
  const month = Number(date.slice(5, 7));
  if (month <= 2 || month === 12) return 'winter';
  if (month <= 5) return 'spring';
  return month <= 8 ? 'summer' : 'autumn';
}

/** The seasons whose clothes suit a temperature, whatever the calendar says. */
function seasonsFor(feelsDay: number): Season[] {
  if (feelsDay < 5) return ['winter'];
  if (feelsDay < 14) return ['autumn', 'spring'];
  return feelsDay <= 20 ? ['spring', 'autumn', 'summer'] : ['summer'];
}

/** In season by the calendar or by the temperature. No seasons at all means all year. */
export function inSeason({ seasons }: Pick<Garment, 'seasons'>, { date, feelsDay }: DayWeather): boolean {
  const now = [seasonOf(date), ...seasonsFor(feelsDay)];
  return seasons.length === 0 || seasons.some((season) => now.includes(season));
}

/**
 * A thick jacket over a T-shirt adds up to enough on paper, but nobody is warm in that in winter.
 * So in the cold there is a layer in between, and a jacket on top, as long as there is one to wear.
 */
export const layersFor = ({ feelsDay }: DayWeather): { mid: boolean; outer: boolean } => ({
  mid: feelsDay < 10,
  outer: feelsDay < 8,
});

/** Without a layer in between, every outfit is light on such a day. */
export const isFreezing = ({ feelsDay }: DayWeather): boolean => feelsDay < 5;

export const shortsAllowed = ({ feelsHigh }: DayWeather): boolean => feelsHigh >= 18;

/** Not a matter of taste, as a cap is: whoever has a beanie wears one when it is this cold. */
export const beanieNeeded = ({ feelsDay }: Pick<DayWeather, 'feelsDay'>): boolean => feelsDay <= 6;

export function headwearAllowed({ category }: Pick<Garment, 'category'>, weather: DayWeather): boolean {
  return category === 'beanie' ? beanieNeeded(weather) : !weather.wet && weather.feelsDay >= 12;
}

/** Socks, tights, headwear and bags do not make an outfit look different. */
export const isDetail = ({ category }: Pick<Garment, 'category'>): boolean => {
  const { slot } = CATEGORY_INFO[category];
  return slot === 'socks' || slot === 'head' || slot === 'bag';
};

/** Below this, a skirt or a dress goes with tights when there are some. */
export const tightsWanted = ({ feelsDay }: Pick<DayWeather, 'feelsDay'>): boolean => feelsDay < 15;

/** Shorts, a skirt or a dress: what goes on the legs shows. */
export const showsLegs = (category: Category | undefined): boolean =>
  category === 'shorts' || category === 'skirt' || category === 'dress';
