import Storage from 'expo-sqlite/kv-store';

import type { DayWeather } from '@/weather/types';

/** The weather that today's outfits were made for. */
export type Basis = { date: string; feelsDay: number; wet: boolean; tooLight: boolean };

const KEY = 'today.basis';

export function readBasis(date: string): Basis | null {
  try {
    const basis = JSON.parse(Storage.getItemSync(KEY) ?? 'null') as Basis | null;
    return basis?.date === date ? basis : null;
  } catch (error) {
    console.warn('Could not read what the outfits were made for', error);
    return null;
  }
}

export function writeBasis({ date, feelsDay, wet }: DayWeather, tooLight: boolean): Basis {
  const basis = { date, feelsDay, wet, tooLight };
  try {
    Storage.setItemSync(KEY, JSON.stringify(basis));
  } catch (error) {
    console.warn('Could not save what the outfits were made for', error);
  }
  return basis;
}

/** Different enough that other clothes make sense. */
export const weatherChanged = (basis: Basis, weather: DayWeather): boolean =>
  basis.date === weather.date && (Math.abs(basis.feelsDay - weather.feelsDay) >= 5 || basis.wet !== weather.wet);
