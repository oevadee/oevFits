/**
 * How long an answer from the cloud counts as new. Showing a screen again within it, such as when
 * switching between Feed and Friends, asks nothing; pulling to refresh always asks.
 */
export const FRESH_FOR = 20_000;

export const isFresh = (at: number | null): boolean => at !== null && Date.now() - at < FRESH_FOR;

export type RefreshOptions = {
  /** Asks only when the last answer is older than FRESH_FOR. */
  ifStale?: boolean;
};
