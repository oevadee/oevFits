import type { DayOutfit } from '@oevfits/core/outfits/types';
import type { Rating, RatingInput, WornDay } from '@oevfits/core/ratings/types';
import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import type { Category, Garment } from '@oevfits/core/wardrobe/types';
import type { DayWeather } from '@oevfits/core/weather/types';
import { useSyncExternalStore } from 'react';

import { storage as outfits, stored } from '@/outfits/today/testing';


// An in-memory stand-in for '@/ratings/storage'. Today's outfit comes from the stand-in for outfits.
let past: WornDay[] = [];
let ratings = new Map<string, Rating>();
let version = 0;
let failing = false;
const listeners = new Set<() => void>();
const change = () => {
  version += 1;
  listeners.forEach((listener) => listener());
};
outfits.subscribeOutfits(change);

export const ratingOf = (wearId: string) => ratings.get(wearId) ?? null;
export function resetRatings(days: WornDay[] = []) {
  past = days;
  ratings = new Map(days.flatMap(({ wearId, rating }) => (rating ? [[wearId, rating] as const] : [])));
  failing = false;
  change();
}
export const failSaving = () => {
  failing = true;
};

export const rated = (input: Partial<RatingInput> = {}): Rating => ({
  id: 'r', createdAt: 0, updatedAt: 0, look: 4, feel: 5, comfort: 3, warmth: 'right', note: '', ...input,
});

export function wornDay(
  date: string, garments: readonly Garment[], patch: { weather?: DayWeather | null; rating?: Rating | null } = {},
): WornDay {
  const items = garments.map(({ id, category }) => ({ slot: CATEGORY_INFO[category as Category].slot, garmentId: id }));
  const outfit: DayOutfit = {
    id: `outfit-${date}`, date, outcome: 'chosen', items, score: 1, rare: false,
    breakdown: { warmth: 1, taste: 1, colour: 1, freshness: 1, pattern: 1 },
  };
  return { wearId: `wear-${date}`, date, outfit, weather: null, rating: null, ...patch };
}

const all = (): WornDay[] => {
  const chosen = stored()
    .filter(({ outcome }) => outcome === 'chosen')
    .map((outfit) => ({ wearId: `wear-${outfit.id}`, date: outfit.date, outfit, weather: null }));
  return [...chosen, ...past]
    .map((day) => ({ ...day, rating: ratingOf(day.wearId) }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
};
const dayBefore = (date: string) => new Date(Date.parse(date) - 86_400_000).toISOString().slice(0, 10);
const find = (date: string) => all().find((day) => day.date === date) ?? null;
const unrated = (today: string) =>
  [find(dayBefore(today)), find(today)].find((day) => day && !day.rating && day.outfit.items.length > 0) ?? null;

const subscribeRatings = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const useChanges = () => useSyncExternalStore(subscribeRatings, () => version);
const state = { loading: false, error: null, retry: () => {} };

export const ratingStorage = {
  getWornDay: async (date: string) => find(date),
  getUnrated: async (today: string) => unrated(today),
  saveRating: async (wearId: string, input: RatingInput) => {
    if (failing) throw new Error('disk full');
    if (!all().some((day) => day.wearId === wearId)) return false;
    ratings.set(wearId, rated(input));
    change();
    return true;
  },
  deleteRating: async (wearId: string) => {
    ratings.delete(wearId);
    change();
  },
  subscribeRatings,
  useWornDay: (date: string) => (useChanges(), { ...state, day: find(date) }),
  useUnrated: (today: string) => (useChanges(), { ...state, day: unrated(today) }),
  useWornDays: () => (useChanges(), { ...state, days: all(), hasMore: false, loadMore: () => {} }),
  useWearsOf: (id: string) => (useChanges(), { ...state, days: all().filter(({ outfit }) => outfit.items.some(({ garmentId }) => garmentId === id)) }),
  useWornCount: () => (useChanges(), all().length),
  useMonthDays: (month: string) => (useChanges(), { ...state, days: all().filter(({ date }) => date.startsWith(month)) }),
};
