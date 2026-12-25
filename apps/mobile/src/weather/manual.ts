import type { DayWeather, ManualWeather } from './types';

export const MANUAL_WEATHER: readonly { value: ManualWeather; label: string; feels: number }[] = [
  { value: 'freezing', label: 'Freezing', feels: -5 },
  { value: 'cold', label: 'Cold', feels: 4 },
  { value: 'mild', label: 'Mild', feels: 13 },
  { value: 'warm', label: 'Warm', feels: 21 },
  { value: 'hot', label: 'Hot', feels: 29 },
];

export function manualDay(date: string, kind: ManualWeather, wet: boolean, now: number): DayWeather {
  const { feels } = MANUAL_WEATHER.find(({ value }) => value === kind)!;
  return {
    date, feelsDay: feels, feelsHigh: feels + 2, feelsLow: feels - 4,
    rainChance: wet ? 100 : 0, rainMm: wet ? 1 : 0, wet, code: null, source: 'manual', fetchedAt: now,
  };
}
