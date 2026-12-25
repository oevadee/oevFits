import { defaultDetails } from '../../wardrobe/categories';
import { CATEGORIES, PATTERNS, SEASONS, type Category, type Garment, type Level } from '../../wardrobe/types';
import type { DayWeather } from '../../weather/types';

import type { SuggestInput } from '../types';

export function garment(id: string, category: Category, patch: Partial<Garment> = {}): Garment {
  return {
    ...defaultDetails(category), id, createdAt: 0, updatedAt: 0,
    photo: { cutoutPath: `${id}/c`, thumbnailPath: `${id}/t`, originalPath: `${id}/o`, width: 800, height: 1000 },
    ...patch,
  };
}

export function weather(feelsDay: number, patch: Partial<DayWeather> = {}): DayWeather {
  return {
    date: '2026-12-17', feelsDay, feelsHigh: feelsDay + 2, feelsLow: feelsDay - 3, rainChance: 0, rainMm: 0,
    wet: false, code: 1, source: 'forecast', fetchedAt: 0, ...patch,
  };
}

export function input(garments: Garment[], day: DayWeather, patch: Partial<SuggestInput> = {}): SuggestInput {
  return {
    garments, weather: day, history: { worn: [], passed: [], rejected: [] },
    count: 4, warmthOffset: 0, taste: {}, pairs: {}, exclude: [], ...patch,
  };
}

/** Repeatable random numbers (mulberry32). */
export function random(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
  const int = (max: number) => Math.floor(next() * max);
  const pick = <T,>(items: readonly T[]): T => items[int(items.length)]!;
  return { next, int, pick, chance: (p: number) => next() < p };
}

export function randomWardrobe(seed: number, size: number): Garment[] {
  const { next, int, pick, chance } = random(seed);
  return Array.from({ length: size }, (_, i) =>
    garment(`g${i}`, pick(CATEGORIES), {
      warmth: (1 + int(5)) as Level,
      seasons: chance(0.2) ? [] : SEASONS.filter(() => chance(0.6)),
      pattern: chance(0.6) ? 'solid' : pick(PATTERNS),
      colors: chance(0.1)
        ? []
        : [{ hex: `#${Math.floor(next() * 0xffffff).toString(16).padStart(6, '0')}`, share: 1 }],
      rainOk: chance(0.3),
    }),
  );
}
