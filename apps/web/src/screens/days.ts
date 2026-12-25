import type { Slot } from '@oevfits/core/wardrobe/types';

import { type Closet, type Garment, type Rating, scoreOf } from '../cloud/closet';

/** Top to bottom, as an outfit is laid out on the phone. */
const SLOT_ORDER: Slot[] = ['head', 'outer', 'mid', 'base', 'dress', 'bottom', 'socks', 'shoes', 'bag'];
export const sortItems = <T extends { slot: Slot }>(items: T[]): T[] =>
  [...items].sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));

export type Day = { date: string; wearId: string; garments: (Garment | undefined)[]; rating: Rating | undefined };

/** What was worn on a day, or undefined. */
export function dayOf(closet: Closet, date: string): Day | undefined {
  const wear = closet.wears.get(date);
  const outfit = wear && closet.outfits.get(wear.outfitId);
  if (!wear || !outfit) return undefined;
  return {
    date,
    wearId: wear.id,
    garments: sortItems(outfit.items).map((item) => closet.garments.get(item.garmentId)),
    rating: closet.ratings.get(wear.id),
  };
}

export type GarmentStats = { worn: number; lastWorn: string | null; rating: number | null; partners: Garment[] };

/** How often a garment was worn, when last, how those days were rated and what it went with most. */
export function statsOf(closet: Closet, garmentId: string): GarmentStats {
  let worn = 0;
  let lastWorn: string | null = null;
  const scores: number[] = [];
  const partners = new Map<string, number>();
  for (const wear of closet.wears.values()) {
    const outfit = closet.outfits.get(wear.outfitId);
    if (!outfit?.items.some((item) => item.garmentId === garmentId)) continue;
    worn += 1;
    if (!lastWorn || wear.date > lastWorn) lastWorn = wear.date;
    const rating = closet.ratings.get(wear.id);
    if (rating) scores.push(scoreOf(rating));
    for (const item of outfit.items) {
      if (item.garmentId !== garmentId) partners.set(item.garmentId, (partners.get(item.garmentId) ?? 0) + 1);
    }
  }
  return {
    worn,
    lastWorn,
    rating: scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null,
    partners: [...partners.entries()].sort((a, b) => b[1] - a[1])
      .map(([id]) => closet.garments.get(id)).filter((garment): garment is Garment => !!garment).slice(0, 3),
  };
}

const long = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const short = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
export const fromDay = (date: string) => new Date(`${date}T00:00:00`);
export const longDate = (date: string) => long.format(fromDay(date));
export const shortDate = (date: string) => short.format(fromDay(date));

export const stars = (score: number) => score.toFixed(1);

/** "Today", "1d ago", "5d ago", or a date: short enough for a stat tile. */
export function shortAgo(date: string, today: string): string {
  const days = Math.round((fromDay(today).getTime() - fromDay(date).getTime()) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days < 14) return `${days}d ago`;
  return shortDate(date);
}
