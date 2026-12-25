import { manualDay } from '@oevfits/core/weather/manual';
import { fetchForecast } from '@oevfits/core/weather/openMeteo';
import type { DayWeather, ManualWeather, Place } from '@oevfits/core/weather/types';

import { dayOf } from '../cloud/closet';

/**
 * The web keeps its own place, like a second phone: the phone's place never leaves the phone. Stored
 * in this browser only, rounded to about 10 km like on the phone.
 */
const PLACE_KEY = 'oevfits-web.place';
const DAYS_KEY = 'oevfits-web.weather';
const MANUAL_KEY = 'oevfits-web.manual';
/** A forecast younger than this is used as it is. */
const FRESH_MS = 60 * 60 * 1000;

function read<T>(key: string): T | null {
  try {
    const json = localStorage.getItem(key);
    return json === null ? null : (JSON.parse(json) as T);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full: it is only asked again next time.
  }
}

const isPlace = (value: Place | null): value is Place =>
  typeof value?.name === 'string' && Number.isFinite(value.latitude) && Number.isFinite(value.longitude);

export const readPlace = (): Place | null => {
  const place = read<Place>(PLACE_KEY);
  return isPlace(place) ? place : null;
};

export function writePlace(place: Place) {
  write(PLACE_KEY, place);
  write(DAYS_KEY, null);
  write(MANUAL_KEY, null);
}

export const tomorrowOf = (now: Date) => dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));

/** The forecast for today, from this browser's cache while it is fresh. */
export async function forecastToday(place: Place, now = new Date()): Promise<DayWeather> {
  const today = dayOf(now);
  const cached = read<{ place: Place; days: DayWeather[] }>(DAYS_KEY);
  const hit = cached?.place.latitude === place.latitude && cached.place.longitude === place.longitude
    ? cached.days.find((day) => day.date === today)
    : undefined;
  if (hit && now.getTime() - hit.fetchedAt < FRESH_MS) return hit;
  try {
    const days = await fetchForecast(place, now, { today, tomorrow: tomorrowOf(now) });
    write(DAYS_KEY, { place, days });
    return days[0]!;
  } catch (error) {
    // Offline, an older forecast of today is still better than none.
    if (hit) return hit;
    throw error;
  }
}

/** "How does it feel outside?", for today only. */
export function readManual(today: string): DayWeather | null {
  const day = read<DayWeather>(MANUAL_KEY);
  return day?.date === today && day.source === 'manual' ? day : null;
}

export function writeManual(today: string, kind: ManualWeather | null, wet = false): DayWeather | null {
  const day = kind ? manualDay(today, kind, wet, Date.now()) : null;
  write(MANUAL_KEY, day);
  return day;
}

/** The browser's position, rounded to about 10 km before it is used or kept. */
export function locate(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('unavailable'));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({
        name: 'Your location',
        latitude: Math.round(coords.latitude * 10) / 10,
        longitude: Math.round(coords.longitude * 10) / 10,
      }),
      (error) => reject(new Error(error.code === error.PERMISSION_DENIED ? 'denied' : 'failed')),
      { maximumAge: 30 * 60 * 1000, timeout: 15_000 },
    );
  });
}
