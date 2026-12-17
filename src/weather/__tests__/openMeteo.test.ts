import { parseForecast, parsePlaces, summarizeDay } from '../openMeteo';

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
const today = (patch = {}, fromHour = 0) => summarizeDay(parseForecast(forecast(patch)), '2026-12-17', 5, fromHour)!;

test('sums up the hours from 8 to 20', () => {
  expect(today()).toEqual({
    date: '2026-12-17', feelsDay: 14, feelsHigh: 20, feelsLow: 8, rainChance: 0, rainMm: 0, wet: false,
    code: 3, source: 'forecast', fetchedAt: 5,
  });
});

test('looks only ahead later in the day, until too little is left', () => {
  expect(today({}, 15).feelsLow).toBe(15);
  expect(today({}, 18).feelsLow).toBe(18);
  expect(today({}, 19).feelsLow).toBe(8);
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
  expect(summarizeDay(parseForecast(forecast({ apparent_temperature: none })), '2026-12-17', 5)).toBeNull();
  expect(summarizeDay(parseForecast(forecast()), '2026-12-25', 5)).toBeNull();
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
