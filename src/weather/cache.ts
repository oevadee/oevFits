import Storage from 'expo-sqlite/kv-store';

import type { DayWeather, Place } from './types';

const PLACE_KEY = 'weather.place';
const DAYS_KEY = 'weather.days';
const MANUAL_KEY = 'weather.manual';

// Everything here can be fetched or asked again, so a failure only costs a moment.
function read<T>(key: string, isValid: (value: T) => boolean): T | null {
  try {
    const json = Storage.getItemSync(key);
    if (json === null) return null;
    const value = JSON.parse(json) as T;
    return isValid(value) ? value : null;
  } catch (error) {
    console.warn(`Could not read ${key}`, error);
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    Storage.setItemSync(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`Could not save ${key}`, error);
  }
}

const isDay = (day: DayWeather | null): boolean =>
  typeof day?.date === 'string' &&
  [day.feelsDay, day.feelsHigh, day.feelsLow, day.rainChance, day.rainMm, day.fetchedAt].every(Number.isFinite) &&
  typeof day.wet === 'boolean';

export const readPlace = () =>
  read<Place>(PLACE_KEY, (place) =>
    typeof place?.name === 'string' && Number.isFinite(place.latitude) && Number.isFinite(place.longitude));
export const writePlace = (place: Place) => write(PLACE_KEY, place);

/** The forecast per date for the current place. */
export const readDays = () => read<DayWeather[]>(DAYS_KEY, (days) => Array.isArray(days) && days.every(isDay)) ?? [];
export const writeDays = (days: DayWeather[]) => write(DAYS_KEY, days);

/** What the user said. Counts for its own date only. */
export const readManual = () => read<DayWeather>(MANUAL_KEY, isDay);
export const writeManual = (day: DayWeather | null) => write(MANUAL_KEY, day);
