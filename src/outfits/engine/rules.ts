import type { DayWeather } from '@/weather/types';
import type { Garment, Season } from '@/wardrobe/types';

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

/** No seasons at all means all year. */
export const inSeason = ({ seasons }: Pick<Garment, 'seasons'>, season: Season): boolean =>
  seasons.length === 0 || seasons.includes(season);

export const shortsAllowed = ({ feelsHigh }: DayWeather): boolean => feelsHigh >= 18;

export function headwearAllowed({ category }: Pick<Garment, 'category'>, { feelsDay, wet }: DayWeather): boolean {
  return category === 'beanie' ? feelsDay <= 6 : !wet && feelsDay >= 12;
}

/** Socks and headwear do not make an outfit a different one. */
export const isDetail = ({ category }: Pick<Garment, 'category'>): boolean =>
  category === 'socks' || category === 'hat' || category === 'beanie';
