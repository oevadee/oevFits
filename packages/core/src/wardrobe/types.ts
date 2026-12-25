/** In the order the wardrobe shows them. */
export const CATEGORIES = [
  'tshirt', 'top', 'shirt', 'sweater', 'hoodie', 'cardigan', 'jacket', 'coat',
  'dress', 'pants', 'shorts', 'skirt', 'socks', 'tights',
  'shoes', 'heels', 'flats', 'boots', 'hat', 'beanie', 'handbag',
] as const;
export type Category = (typeof CATEGORIES)[number];

/**
 * The part of an outfit a garment fills. An outfit has a base and a bottom, or a dress in their place,
 * and one pair of shoes. The rest is optional, with at most one garment per slot. Socks matter mostly
 * with bare legs.
 */
export type Slot = 'head' | 'outer' | 'mid' | 'base' | 'dress' | 'bag' | 'bottom' | 'socks' | 'shoes';

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

export const PATTERNS = [
  'solid', 'graphic', 'embroidery', 'pattern', 'jersey', 'multicolor',
] as const;
export type Pattern = (typeof PATTERNS)[number];

/** What a garment is worn for. A garment may have several, or none. */
export const OCCASIONS = ['everyday', 'work', 'sport', 'going-out', 'formal'] as const;
export type Occasion = (typeof OCCASIONS)[number];

export const STATUSES = ['available', 'laundry', 'archived'] as const;
export type Status = (typeof STATUSES)[number];
/** Every status, for a filter that must see archived garments too. One stable value, so hooks keep their key. */
export const ANY_STATUS: readonly Status[] = STATUSES;

/** 1 is lightest, 5 is warmest. */
export type Level = 1 | 2 | 3 | 4 | 5;

export type GarmentColor = {
  /** '#RRGGBB' in sRGB. */
  hex: string;
  /** Share of the visible garment, 0..1. */
  share: number;
};

/** What the user can fill in or change. */
export type GarmentDetails = {
  /** May be empty. Show `displayName` instead of this. */
  name: string;
  category: Category;
  seasons: Season[];
  warmth: Level;
  pattern: Pattern;
  /** Largest share first. */
  colors: GarmentColor[];
  rainOk: boolean;
  /** Empty means untagged: worn whatever the occasion is when occasions are off, or set to All. */
  occasions: Occasion[];
  status: Status;
  note: string;
};

/** Paths are relative to the document directory. The cutout is trimmed to the garment, without margin. */
export type GarmentPhoto = {
  cutoutPath: string;
  thumbnailPath: string;
  originalPath: string;
  /** Size of the cutout in px. Its proportions drive the framing. */
  width: number;
  height: number;
};

export type Garment = GarmentDetails & {
  id: string;
  createdAt: number;
  updatedAt: number;
  photo: GarmentPhoto;
};

/** What adding hands to storage. URIs are cache files; storage copies them and cleans up. */
export type NewGarment = GarmentDetails & {
  photo: {
    cutoutUri: string;
    thumbnailUri: string;
    originalUri: string;
    format: 'webp' | 'png';
    width: number;
    height: number;
  };
};
