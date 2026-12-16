import type { Frame } from './framing';
import type { Category, GarmentDetails, Level, Season, Slot } from './types';

type CategoryInfo = {
  label: string;
  plural: string;
  slot: Slot;
  frame: Frame;
  /** How to lay it down for the photo, shown next to the outline. */
  tip: string;
  defaults: { warmth: Level; formality: Level; seasons: Season[]; rainOk?: boolean };
};

const ALL: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const COLD: Season[] = ['autumn', 'winter'];
const MILD: Season[] = ['spring', 'autumn'];

// Within a category every garment hangs from, or stands on, the same line.
const TOP: Frame = { x: 0.07, y: 0.12, width: 0.86, height: 0.76, anchor: 'top' };
const LONG: Frame = { x: 0.12, y: 0.06, width: 0.76, height: 0.88, anchor: 'top' };
const SHORT: Frame = { x: 0.14, y: 0.2, width: 0.72, height: 0.6, anchor: 'top' };
const SHOES: Frame = { x: 0.17, y: 0.18, width: 0.66, height: 0.64, anchor: 'bottom' };
const SMALL: Frame = { x: 0.17, y: 0.18, width: 0.66, height: 0.64, anchor: 'center' };

export const CATEGORY_INFO: Record<Category, CategoryInfo> = {
  tshirt: {
    label: 'T-shirt', plural: 'T-shirts', slot: 'top', frame: TOP,
    tip: 'Lay it flat, collar at the top, sleeves out to the sides.',
    defaults: { warmth: 1, formality: 2, seasons: ['spring', 'summer', 'autumn'] },
  },
  shirt: {
    label: 'Shirt', plural: 'Shirts', slot: 'top', frame: TOP,
    tip: 'Button it up, collar at the top, sleeves straight down beside the body.',
    defaults: { warmth: 2, formality: 4, seasons: ALL },
  },
  sweater: {
    label: 'Sweater', plural: 'Sweaters', slot: 'mid', frame: TOP,
    tip: 'Collar at the top, sleeves straight down beside the body.',
    defaults: { warmth: 4, formality: 3, seasons: COLD },
  },
  hoodie: {
    label: 'Hoodie', plural: 'Hoodies', slot: 'mid', frame: TOP,
    tip: 'Hood flat at the top, sleeves straight down beside the body.',
    defaults: { warmth: 3, formality: 1, seasons: ['spring', 'autumn', 'winter'] },
  },
  jacket: {
    label: 'Jacket', plural: 'Jackets', slot: 'outer', frame: TOP,
    tip: 'Close it, collar at the top, sleeves straight down beside the body.',
    defaults: { warmth: 3, formality: 3, seasons: MILD },
  },
  coat: {
    label: 'Coat', plural: 'Coats', slot: 'outer', frame: LONG,
    tip: 'Close it, collar at the top, sleeves straight down beside the body.',
    defaults: { warmth: 5, formality: 3, seasons: ['winter'] },
  },
  trousers: {
    label: 'Trousers', plural: 'Trousers', slot: 'bottom', frame: LONG,
    tip: 'Waist at the top, legs straight and slightly apart.',
    defaults: { warmth: 3, formality: 3, seasons: ALL },
  },
  shorts: {
    label: 'Shorts', plural: 'Shorts', slot: 'bottom', frame: SHORT,
    tip: 'Waist at the top, legs slightly apart.',
    defaults: { warmth: 1, formality: 1, seasons: ['summer'] },
  },
  skirt: {
    label: 'Skirt', plural: 'Skirts', slot: 'bottom', frame: SHORT,
    tip: 'Waist at the top, hem spread evenly.',
    defaults: { warmth: 2, formality: 3, seasons: ['spring', 'summer'] },
  },
  dress: {
    label: 'Dress', plural: 'Dresses', slot: 'onepiece', frame: LONG,
    tip: 'Neckline at the top, hem spread evenly.',
    defaults: { warmth: 2, formality: 3, seasons: ['spring', 'summer'] },
  },
  shoes: {
    label: 'Shoes', plural: 'Shoes', slot: 'shoes', frame: SHOES,
    tip: 'Both shoes side by side, toes at the top, seen from above.',
    defaults: { warmth: 2, formality: 2, seasons: ALL },
  },
  hat: {
    label: 'Hat', plural: 'Hats', slot: 'accessory', frame: SMALL,
    tip: 'Lay it flat with the front at the bottom.',
    defaults: { warmth: 3, formality: 1, seasons: COLD },
  },
  bag: {
    label: 'Bag', plural: 'Bags', slot: 'accessory', frame: SMALL,
    tip: 'Lay it flat with the opening at the top.',
    defaults: { warmth: 1, formality: 2, seasons: ALL, rainOk: true },
  },
  other: {
    label: 'Other', plural: 'Other', slot: 'accessory', frame: SMALL,
    tip: 'Lay it flat and centred.',
    defaults: { warmth: 1, formality: 2, seasons: ALL },
  },
};

export function defaultDetails(category: Category): GarmentDetails {
  const { warmth, formality, seasons, rainOk = false } = CATEGORY_INFO[category].defaults;
  return {
    name: '', category, seasons: [...seasons], warmth, formality, pattern: 'solid',
    colors: [], rainOk, status: 'available', note: '',
  };
}

export function displayName({ name, category }: Pick<GarmentDetails, 'name' | 'category'>): string {
  return name.trim() || CATEGORY_INFO[category].label;
}
