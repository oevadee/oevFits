import type { DayOutfit } from '../outfits/types';
import type { DayWeather } from '../weather/types';

/** 1 is bad, 5 is great. */
export type Score = 1 | 2 | 3 | 4 | 5;
export type WarmthFelt = 'cold' | 'right' | 'hot';

export type RatingInput = {
  /** How it looked. */
  look: Score;
  /** How it made the wearer feel. */
  feel: Score;
  comfort: Score;
  warmth: WarmthFelt;
  note: string;
};

export type Rating = RatingInput & { id: string; createdAt: number; updatedAt: number };

/** A day on which an outfit was worn. */
export type WornDay = {
  wearId: string;
  /** YYYY-MM-DD. */
  date: string;
  /** Without garments that have been deleted since. */
  outfit: DayOutfit;
  weather: DayWeather | null;
  rating: Rating | null;
};

/** A worn day, and whether all its garments still exist. */
export type StoredDay = WornDay & { complete: boolean };

/** What learning needs from a day. */
export type RatedDay = StoredDay & { rating: Rating };

/** What ratings say about the owner. Goes into SuggestInput. */
export type Learned = {
  taste: Record<string, number>;
  pairs: Record<string, number>;
  warmthOffset: number;
};

/** The same key for both orders. */
export const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
