import { loadKv, writeKv } from '@/db/kv';
import type { DayWeather } from '@/weather/types';

/** The weather that today's outfits were made for. */
export type Basis = {
  date: string;
  feelsDay: number;
  wet: boolean;
  tooLight: boolean;
  /** In clo, as learned from ratings: the target was `targetClo(feelsDay, warmthOffset)`. */
  warmthOffset: number;
};

const KEY = 'today.basis';
const WHAT = 'what the outfits were made for';

export function readBasis(date: string): Basis | null {
  return loadKv(KEY, {
    parse: (saved) => {
      const basis = JSON.parse(saved ?? 'null') as Basis | null;
      if (basis?.date !== date) return null;
      // App 0.4.0 did not learn, nor write this down.
      return { ...basis, warmthOffset: Number.isFinite(basis.warmthOffset) ? basis.warmthOffset : 0 };
    },
    fallback: null,
    what: WHAT,
  });
}

export function writeBasis(basis: Basis): Basis {
  writeKv(KEY, JSON.stringify(basis), WHAT);
  return basis;
}

/** Different enough that other clothes make sense. */
export const weatherChanged = (basis: Basis, weather: DayWeather): boolean =>
  basis.date === weather.date && (Math.abs(basis.feelsDay - weather.feelsDay) >= 5 || basis.wet !== weather.wet);
