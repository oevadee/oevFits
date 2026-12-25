import type { DayWeather, Place } from './types';

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const SEARCH_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const TIMEOUT_MS = 10_000;

// When people are out.
const FIRST_HOUR = 8;
const LAST_HOUR = 20;
const MIN_HOURS = 3;

const FIELDS = [
  'apparent_temperature', 'precipitation', 'precipitation_probability', 'snowfall', 'weather_code',
] as const;

type Hour = {
  /** 'YYYY-MM-DDTHH:MM' in the time zone of the place. */
  time: string;
  feels: number | null;
  mm: number | null;
  chance: number | null;
  snow: number | null;
  code: number | null;
};

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort);
  const timer = setTimeout(abort, TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}`);
    // Reading the body can hang too, so it stays inside the timeout.
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const numberOrNull = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const round = (value: number, digits = 1) => Number(value.toFixed(digits)) + 0;

export type Forecast = { hours: Hour[]; offsetSeconds: number | null };

/** Throws when the answer does not look like a forecast. */
export function parseForecast(json: unknown): Forecast {
  const hourly = isRecord(json) ? json.hourly : null;
  if (!isRecord(hourly) || !Array.isArray(hourly.time)) throw new Error('The forecast has no hours');
  const { time } = hourly;
  const columns = FIELDS.map((field) => {
    const column = hourly[field];
    if (!Array.isArray(column) || column.length !== time.length) throw new Error(`The forecast has no ${field}`);
    return column as unknown[];
  });
  const hours = time.map((value: unknown, index) => {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:/.test(value)) throw new Error('Unknown time in the forecast');
    const [feels, mm, chance, snow, code] = columns.map((column) => numberOrNull(column[index]));
    return { time: value, feels: feels!, mm: mm!, chance: chance!, snow: snow!, code: code! };
  });
  return { hours, offsetSeconds: isRecord(json) ? numberOrNull(json.utc_offset_seconds) : null };
}

/** The clock of a place as 'YYYY-MM-DDTHH', like the times in its forecast. */
export function clockAt(now: Date, offsetSeconds: number | null): string {
  const offset = offsetSeconds ?? -now.getTimezoneOffset() * 60;
  return new Date(now.getTime() + offset * 1000).toISOString().slice(0, 13);
}

/**
 * The weather of `date` for the hours people are out. Skips the hours before `from`, a time like
 * 'YYYY-MM-DDTHH', but keeps the last three of the day: fewer say too little.
 * Null when the forecast does not cover the day.
 */
export function summarizeDay(
  hours: readonly Hour[], date: string, fetchedAt: number, from = '',
): DayWeather | null {
  const day = hours.filter(({ time, feels }) => {
    const hour = Number(time.slice(11, 13));
    return time.startsWith(date) && feels !== null && hour >= FIRST_HOUR && hour <= LAST_HOUR;
  });
  if (day.length < MIN_HOURS) return null;
  const ahead = day.filter(({ time }) => time.slice(0, 13) >= from);
  const used = ahead.length >= MIN_HOURS ? ahead : day.slice(-MIN_HOURS);

  const feels = used.map((hour) => hour.feels!);
  const sum = (values: (number | null)[]) => values.reduce<number>((total, value) => total + (value ?? 0), 0);
  const max = (values: (number | null)[]) => values.reduce<number>((most, value) => Math.max(most, value ?? 0), 0);
  const rainChance = max(used.map(({ chance }) => chance));
  const rainMm = round(sum(used.map(({ mm }) => mm)));
  const codes = used.flatMap(({ code }) => (code === null ? [] : [code]));
  return {
    date,
    feelsDay: round(sum(feels) / feels.length),
    feelsHigh: round(Math.max(...feels)),
    feelsLow: round(Math.min(...feels)),
    rainChance,
    rainMm,
    wet: rainMm >= 0.5 || rainChance >= 60 || sum(used.map(({ snow }) => snow)) > 0,
    // WMO codes rise from clear sky to thunderstorm.
    code: codes.length > 0 ? Math.max(...codes) : null,
    source: 'forecast',
    fetchedAt,
  };
}

/** Today and tomorrow, so that tomorrow morning works offline too. */
export async function fetchForecast(
  { latitude, longitude }: Place, now: Date, dates: { today: string; tomorrow: string }, signal?: AbortSignal,
): Promise<DayWeather[]> {
  // The phone's own dates: in another time zone it may already be tomorrow, or still yesterday.
  const query =
    `latitude=${latitude}&longitude=${longitude}&hourly=${FIELDS.join(',')}&timezone=auto` +
    `&start_date=${dates.today}&end_date=${dates.tomorrow}`;
  const { hours, offsetSeconds } = parseForecast(await getJson(`${FORECAST_URL}?${query}`, signal));
  const today = summarizeDay(hours, dates.today, now.getTime(), clockAt(now, offsetSeconds));
  if (!today) throw new Error('The forecast does not cover today');
  const tomorrow = summarizeDay(hours, dates.tomorrow, now.getTime());
  return tomorrow ? [today, tomorrow] : [today];
}

/** About 10 km, so the exact position never leaves the phone. */
export const roundCoordinate = (value: number): number => round(value, 1);

export type FoundPlace = Place & {
  /** Region and country, to tell cities with the same name apart. */
  detail: string;
};

export async function searchPlaces(name: string, signal?: AbortSignal): Promise<FoundPlace[]> {
  const query = `name=${encodeURIComponent(name.trim())}&count=8&language=en&format=json`;
  return parsePlaces(await getJson(`${SEARCH_URL}?${query}`, signal));
}

/** Without a match, Open-Meteo leaves `results` out. */
export function parsePlaces(json: unknown): FoundPlace[] {
  if (!isRecord(json)) throw new Error('Unknown answer to the search');
  if (json.results === undefined) return [];
  if (!Array.isArray(json.results)) throw new Error('Unknown answer to the search');
  return json.results.flatMap((result: unknown) => {
    if (!isRecord(result) || typeof result.name !== 'string') return [];
    const latitude = numberOrNull(result.latitude);
    const longitude = numberOrNull(result.longitude);
    if (latitude === null || longitude === null) return [];
    const detail = [result.admin1, result.country].filter((part) => typeof part === 'string' && part !== result.name);
    return [{
      name: result.name,
      detail: detail.join(', '),
      latitude: roundCoordinate(latitude),
      longitude: roundCoordinate(longitude),
    }];
  });
}
