/** How many outfits to suggest per day, for the phone and the web. */
export const OUTFIT_COUNTS = [3, 4, 5] as const;
export type OutfitCount = (typeof OUTFIT_COUNTS)[number];

export const DEFAULT_OUTFIT_COUNT: OutfitCount = 4;

export const isOutfitCount = (value: unknown): value is OutfitCount => OUTFIT_COUNTS.some((count) => count === value);
