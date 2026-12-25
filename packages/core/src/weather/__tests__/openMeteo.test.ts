import { describe, expect, test, vi } from 'vitest';

import { clockAt, fetchForecast, parseForecast, parsePlaces, summarizeDay } from '../openMeteo';

const two = (n: number) => String(n).padStart(2, '0');
/** Two days where it feels like the hour of the day. */
function forecast(patch: Record<string, unknown> = {}) {
  const hours = Array.from({ length: 48 }, (_, i) => i);
  const zeros = hours.map(() => 0);
  return {
    hourly: {
      time: hours.map((i) => `2026-12-${i < 24 ? 17 : 18}T${two(i % 24)}:00`),
      apparent_temperature: hours.map((i) => i % 24),
      precipitation: zeros, precipitation_probability: zeros, snowfall: zeros, weather_code: zeros.map(() => 3),
      ...patch,
    },
  };
}
const at = (hour: number, value: number) => Array.from({ length: 48 }, (_, i) => (i === hour ? value : 0));
const today = (patch = {}, hour = 0) =>
  summarizeDay(parseForecast(forecast(patch)).hours, '2026-12-17', 5, `2026-12-17T${two(hour)}`)!;

test('sums up the hours from 8 to 20', () => {
  expect(today()).toEqual({
    date: '2026-12-17', feelsDay: 14, feelsHigh: 20, feelsLow: 8, rainChance: 0, rainMm: 0, wet: false,
    code: 3, source: 'forecast', fetchedAt: 5,
  });
});

test('looks only ahead later in the day, until too little is left', () => {
  expect(today({}, 15).feelsLow).toBe(15);
  expect(today({}, 18).feelsLow).toBe(18);
  // Then the last three hours say more about the evening than the whole day.
  expect(today({}, 19).feelsLow).toBe(18);
  expect(today({}, 23).feelsLow).toBe(18);
});

test('knows when it is wet', () => {
  expect(today({ precipitation: at(10, 0.4) }).wet).toBe(false);
  expect(today({ precipitation: at(10, 0.6) })).toMatchObject({ wet: true, rainMm: 0.6 });
  expect(today({ precipitation_probability: at(10, 60) })).toMatchObject({ wet: true, rainChance: 60 });
  expect(today({ snowfall: at(10, 0.1), weather_code: at(10, 71) })).toMatchObject({ wet: true, code: 71 });
  // At night nobody cares.
  expect(today({ precipitation: at(3, 9) }).wet).toBe(false);
});

test('copes with gaps', () => {
  const none = Array.from({ length: 48 }, () => null);
  expect(today({ precipitation_probability: none, weather_code: none })).toMatchObject({ rainChance: 0, code: null });
  expect(summarizeDay(parseForecast(forecast({ apparent_temperature: none })).hours, '2026-12-17', 5)).toBeNull();
  expect(summarizeDay(parseForecast(forecast()).hours, '2026-12-25', 5)).toBeNull();
});

test.each([null, {}, { hourly: {} }, { error: true, reason: 'x' }, forecast({ snowfall: [1] }), forecast({ time: [1] })])(
  'refuses an answer that is not a forecast',
  (json) => expect(() => parseForecast(json)).toThrow(),
);

test('reads places, rounded to 0.1 degrees', () => {
  expect(
    parsePlaces({
      results: [
        { name: 'Warsaw', admin1: 'Mazovia', country: 'Poland', latitude: 52.22977, longitude: 21.01178 },
        { name: 'Nowhere' },
      ],
    }),
  ).toEqual([{ name: 'Warsaw', detail: 'Mazovia, Poland', latitude: 52.2, longitude: 21 }]);
  expect(parsePlaces({ generationtime_ms: 1 })).toEqual([]);
  expect(() => parsePlaces('no')).toThrow();
});

describe('in another time zone', () => {
  // 20:30 on the 17th in UTC.
  const now = new Date(Date.UTC(2026, 11, 17, 20, 30));

  test('reads the clock of the place', () => {
    expect(clockAt(now, 9 * 3600)).toBe('2026-12-18T05');
    expect(clockAt(now, -10 * 3600)).toBe('2026-12-17T10');
  });

  test('asks for the dates of the phone, and looks ahead from the hour over there', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const ask = async (hours: number) => {
      const json = { ...forecast(), utc_offset_seconds: hours * 3600 };
      fetch.mockResolvedValueOnce({ ok: true, json: async () => json } as Response);
      const place = { name: 'x', latitude: 1.5, longitude: 2 };
      return fetchForecast(place, now, { today: '2026-12-17', tomorrow: '2026-12-18' });
    };
    // In Honolulu it is 10 in the morning; in Tokyo the 17th is over.
    expect((await ask(-10)).map(({ feelsLow }) => feelsLow)).toEqual([10, 8]);
    expect((await ask(9)).map(({ feelsLow }) => feelsLow)).toEqual([18, 8]);
    const url = String(fetch.mock.calls[0]![0]);
    expect(url).toContain('start_date=2026-12-17&end_date=2026-12-18');
    expect(url).not.toContain('forecast_days');
    fetch.mockRestore();
  });
});
