import type { Garment, Occasion, Slot } from '../wardrobe/types';
import type { DayWeather } from '../weather/types';

export type OutfitItem = { slot: Slot; garmentId: string };

/** Each part is 0..1 before weighting. */
export type ScoreBreakdown = {
  warmth: number;
  taste: number;
  colour: number;
  freshness: number;
  pattern: number;
};

export type OutfitPlan = {
  /** In the order of OUTFIT_SLOTS, one garment per slot. */
  items: OutfitItem[];
  /** Weighted, 0..1. */
  score: number;
  breakdown: ScoreBreakdown;
  /** Fills the place kept for clothes that are rarely worn. */
  rare: boolean;
};

/** Top to bottom, as outfits are drawn. */
export const OUTFIT_SLOTS = ['head', 'outer', 'mid', 'base', 'dress', 'bag', 'bottom', 'socks', 'shoes'] as const satisfies readonly Slot[];

/** What happened before, as far as the rules care. Dates are YYYY-MM-DD. */
export type OutfitHistory = {
  worn: { date: string; garmentIds: string[] }[];
  /** Offered but not picked. Only a short rest, never a dislike. */
  passed: { date: string; garmentIds: string[] }[];
  /** "Not for me". */
  rejected: { date: string; garmentIds: string[] }[];
};

export type SuggestInput = {
  /** Available garments only. */
  garments: Garment[];
  weather: DayWeather;
  history: OutfitHistory;
  /** 3 to 5. */
  count: number;
  /** Learned warmth preference in clo, -0.4..0.4. 0 until ratings say otherwise. */
  warmthOffset: number;
  /** Learned liking per garment, 0..1. Missing means no ratings yet. */
  taste: Record<string, number>;
  /** Learned liking of two garments together, 0..1, keyed by pairKey. Missing means unknown. */
  pairs: Record<string, number>;
  /** Combinations already offered today, so "Show others" brings new ones. */
  exclude: string[][];
  /** Added to the wardrobe today. "Show others" brings these first. */
  added?: readonly string[];
  /**
   * Locked in: every outfit wears these, whatever the weather says, and the rest changes. At most one
   * per slot. Ones that are not among the available garments are left out.
   */
  locked?: readonly string[];
  /** Only clothes tagged with it, besides the locked ones. None is All: every garment, tagged or not. */
  occasion?: Occasion | null;
  /**
   * The learned taste model: what it adds to an outfit's taste, about -0.4..0.4. It knows rules like
   * "navy with beige" that carry over to clothes never rated. Missing until there is history.
   */
  style?: Style | null;
};

/** Scores a whole outfit by learned taste. */
export type Style = (garments: readonly Garment[]) => number;

export type SuggestProblem =
  /** These essential categories have nothing available that fits the season. A dress does for both base and bottom. */
  | { kind: 'missing'; needs: ('base' | 'bottom' | 'shoes')[] }
  /** There would be more, but the owner said "Not for me" to them. */
  | { kind: 'rejected' }
  /** Everything that fits has been offered. */
  | { kind: 'exhausted' };

export type SuggestResult = {
  /** Best first. May be fewer than asked for. */
  outfits: OutfitPlan[];
  /** Why there are fewer than asked for. */
  problem: SuggestProblem | null;
  /** Even the warmest clothes are light for this day. The outfits are the warmest there are. */
  tooLight: boolean;
};

/** An outfit as stored for a day. */
export type DayOutfit = OutfitPlan & {
  id: string;
  date: string;
  outcome: 'shown' | 'chosen' | 'rejected';
};
