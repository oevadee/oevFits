import { manualDay } from '@oevfits/core/weather/manual';
import { fetchForecast } from '@oevfits/core/weather/openMeteo';
import type { DayWeather, ManualWeather, Place } from '@oevfits/core/weather/types';

import { createChanges } from '@/db/changes';

import { readDays, readManual, readPlace, writeDays, writeManual, writePlace } from './cache';
import { calendarDate } from './date';

const MAX_AGE_MS = 3 * 3_600_000;
/** After a failure, wait a little before trying again by itself. */
const RETRY_MS = 60_000;

export type WeatherState = {
  place: Place | null;
  /** Forecasts for the place, one per date. */
  days: DayWeather[];
  manual: DayWeather | null;
  loading: boolean;
  /** The last attempt failed. `days` may still have an older forecast. */
  failed: boolean;
};

const { subscribe, notify } = createChanges();
export { subscribe };

let state: WeatherState | null = null;
let running: AbortController | null = null;
let failedAt = 0;

/** Reads the saved weather on first use, so the first frame already has it. */
export function getState(): WeatherState {
  state ??= { place: readPlace(), days: readDays(), manual: readManual(), loading: false, failed: false };
  return state;
}

function update(patch: Partial<WeatherState>): void {
  state = { ...getState(), ...patch };
  notify();
}

export function setPlace(place: Place): void {
  writePlace(place);
  writeDays([]);
  writeManual(null);
  update({ place, days: [], manual: null, failed: false });
  void refresh({ force: true });
}

export function setManualWeather(kind: ManualWeather, wet = false): void {
  const manual = manualDay(calendarDate(), kind, wet, Date.now());
  writeManual(manual);
  update({ manual });
}

/** Back to the forecast. */
export function clearManualWeather(): void {
  writeManual(null);
  update({ manual: null });
  void refresh();
}

/** Fetches when there is no recent forecast for today. Never throws. */
export async function refresh({ force = false } = {}): Promise<void> {
  const { place, days } = getState();
  if (!place) return;
  const now = new Date();
  const today = calendarDate(now);
  if (!force) {
    const cached = days.find(({ date }) => date === today);
    const age = cached ? now.getTime() - cached.fetchedAt : Infinity;
    if (running || (age >= 0 && age < MAX_AGE_MS) || now.getTime() - failedAt < RETRY_MS) return;
  }
  running?.abort();
  const request = new AbortController();
  running = request;
  update({ loading: true });
  try {
    const tomorrow = calendarDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
    const fetched = await fetchForecast(place, now, { today, tomorrow }, request.signal);
    // Another place was chosen in the meantime.
    if (running !== request) return;
    failedAt = 0;
    writeDays(fetched);
    update({ days: fetched, loading: false, failed: false });
  } catch (error) {
    if (running !== request) return;
    console.warn('Could not load the forecast', error);
    failedAt = Date.now();
    update({ loading: false, failed: true });
  } finally {
    if (running === request) running = null;
  }
}
