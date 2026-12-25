import type { WornDay } from '@oevfits/core/ratings/types';
import { useCallback, useState } from 'react';

import { useLive } from '@/db/useLive';
import { subscribeOutfits } from '@/outfits/storage/store';
import { subscribe as subscribeGarments } from '@/wardrobe/storage/store';

import { countWornDays, getUnrated, getWornDay, listWornDays, listWornDaysWith, subscribeRatings } from './store';

/** A worn day changes with its rating, with what was chosen, and when a garment is deleted. */
function subscribe(listener: () => void): () => void {
  const stops = [subscribeRatings, subscribeOutfits, subscribeGarments].map((start) => start(listener));
  return () => stops.forEach((stop) => stop());
}

type DayState = { day: WornDay | null; loading: boolean; error: string | null; retry: () => void };

function useDay(load: (date: string) => Promise<WornDay | null>, date: string): DayState {
  const { data, current, loading, error, retry } = useLive<WornDay | null>(subscribe, load, date, null);
  return { day: current ? data : null, loading, error, retry };
}

/** `day` is null while loading and when nothing was chosen on that date. */
export const useWornDay = (date: string): DayState => useDay(getWornDay, date);

/** The day to ask about, or null. See `getUnrated`. */
export const useUnrated = (today: string): DayState => useDay(getUnrated, today);

const NO_DAYS: WornDay[] = [];

/** How many days had an outfit, ever. Null while loading or when it could not be read. */
export function useWornCount(): number | null {
  const { data, loading, error } = useLive<number | null>(subscribe, loadCount, '', null);
  return loading || error ? null : data;
}
const loadCount = (): Promise<number | null> => countWornDays();

/** The days a garment was worn, newest first. */
export function useWearsOf(garmentId: string): { days: WornDay[]; loading: boolean; error: string | null; retry: () => void } {
  const { data, current, loading, error, retry } = useLive<WornDay[]>(subscribe, listWornDaysWith, garmentId, NO_DAYS);
  return { days: current ? data : NO_DAYS, loading, error, retry };
}

/** The worn days of one month ('YYYY-MM'), newest first. */
export function useMonthDays(month: string): { days: WornDay[]; loading: boolean; error: string | null; retry: () => void } {
  // The month before stays on screen until the next one is read, so the calendar never flashes empty.
  const { data, loading, error, retry } = useLive<WornDay[]>(subscribe, loadMonth, month, NO_DAYS);
  return { days: data, loading, error, retry };
}

async function loadMonth(month: string): Promise<WornDay[]> {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7));
  const next = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-01`;
  const days = await listWornDays({ before: next, limit: 31 });
  return days.filter(({ date }) => date.startsWith(month));
}

const PAGE = 30;
type Pages = { days: WornDay[]; hasMore: boolean };
const NO_PAGES: Pages = { days: [], hasMore: false };

/** Everything that was worn, newest first. `loadMore` may be called at any time, also too often. */
export function useWornDays(): {
  days: WornDay[];
  loading: boolean;
  error: string | null;
  retry: () => void;
  hasMore: boolean;
  loadMore: () => void;
} {
  // All pages are read again after a change, so that a day can never be missing or appear twice.
  const [pager] = useState(() => {
    const state = { wanted: PAGE };
    const load = async (): Promise<Pages> => {
      const { wanted } = state;
      const days = await listWornDays({ limit: wanted + 1 });
      return { days: days.slice(0, wanted), hasMore: days.length > wanted };
    };
    return { state, load };
  });
  const { data, loading, error, retry } = useLive(subscribe, pager.load, '', NO_PAGES);
  const { days, hasMore } = data;
  const loadMore = useCallback(() => {
    // Until the page that was asked for is there, asking again changes nothing.
    if (!hasMore || days.length < pager.state.wanted) return;
    // eslint-disable-next-line react-hooks/immutability -- `state` is there to be changed: `load` reads it.
    pager.state.wanted += PAGE;
    retry();
  }, [pager, hasMore, days.length, retry]);
  return { days, loading, error, retry, hasMore, loadMore };
}
