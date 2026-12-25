import type { Frame } from './framing';
import type { Category, GarmentDetails, Level, Season, Slot } from './types';

type CategoryInfo = {
  label: string;
  plural: string;
  slot: Slot;
  frame: Frame;
  /** How to lay it down for the photo, shown next to the outline. */
  tip: string;
  defaults: { warmth: Level; seasons: Season[]; rainOk?: boolean };
};

const ALL: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const COLD: Season[] = ['autumn', 'winter'];

// Within a category every garment hangs from, or stands on, the same line.
const TOP: Frame = { x: 0.07, y: 0.12, width: 0.86, height: 0.76, anchor: 'top' };
// Lower than TOP, so that tank tops and tees come out closer in size.
const TEE: Frame = { x: 0.07, y: 0.19, width: 0.86, height: 0.62, anchor: 'top' };
const LONG: Frame = { x: 0.12, y: 0.06, width: 0.76, height: 0.88, anchor: 'top' };
const SHORT: Frame = { x: 0.14, y: 0.2, width: 0.72, height: 0.6, anchor: 'top' };
const SHOES: Frame = { x: 0.1, y: 0.2, width: 0.8, height: 0.58, anchor: 'bottom' };
const SMALL: Frame = { x: 0.17, y: 0.18, width: 0.66, height: 0.64, anchor: 'center' };
// A dress or a coat is long: it hangs from the same line as a top and reaches further down.
const DRESS: Frame = { x: 0.1, y: 0.04, width: 0.8, height: 0.92, anchor: 'top' };
const SKIRT: Frame = { x: 0.14, y: 0.16, width: 0.72, height: 0.68, anchor: 'top' };
const BAG: Frame = { x: 0.14, y: 0.16, width: 0.72, height: 0.68, anchor: 'bottom' };
const WARM: Season[] = ['spring', 'summer'];
const NOT_SUMMER: Season[] = ['spring', 'autumn', 'winter'];

export const CATEGORY_INFO: Record<Category, CategoryInfo> = {
  tshirt: {
    label: 'T-shirt', plural: 'T-shirts', slot: 'base', frame: TEE,
    tip: 'Lay it flat, collar at the top, sleeves out to the sides. Tank tops go here too.',
    defaults: { warmth: 1, seasons: ALL },
  },
  top: {
    label: 'Top', plural: 'Tops', slot: 'base', frame: TEE,
    tip: 'Lay it flat, neckline at the top, sleeves or straps out to the sides. Blouses go here too.',
    defaults: { warmth: 1, seasons: ALL },
  },
  shirt: {
    label: 'Shirt', plural: 'Shirts', slot: 'mid', frame: TOP,
    tip: 'Button it up, collar at the top, sleeves straight down beside the body.',
    defaults: { warmth: 2, seasons: ALL },
  },
  sweater: {
    label: 'Sweater', plural: 'Sweaters', slot: 'mid', frame: TOP,
    tip: 'Collar at the top, sleeves straight down beside the body.',
    defaults: { warmth: 4, seasons: COLD },
  },
  hoodie: {
    label: 'Hoodie', plural: 'Hoodies', slot: 'mid', frame: TOP,
    tip: 'Hood flat at the top, sleeves straight down beside the body.',
    defaults: { warmth: 3, seasons: ['spring', 'autumn', 'winter'] },
  },
  cardigan: {
    label: 'Cardigan', plural: 'Cardigans', slot: 'mid', frame: TOP,
    tip: 'Button it up, collar at the top, sleeves straight down beside the body.',
    defaults: { warmth: 3, seasons: NOT_SUMMER },
  },
  jacket: {
    label: 'Jacket', plural: 'Jackets', slot: 'outer', frame: TOP,
    tip: 'Close it, collar at the top, sleeves straight down beside the body.',
    defaults: { warmth: 3, seasons: ['spring', 'autumn', 'winter'] },
  },
  coat: {
    label: 'Coat', plural: 'Coats', slot: 'outer', frame: DRESS,
    tip: 'Close it, collar at the top, sleeves straight down beside the body.',
    defaults: { warmth: 4, seasons: COLD },
  },
  dress: {
    label: 'Dress', plural: 'Dresses', slot: 'dress', frame: DRESS,
    tip: 'Lay it flat, neckline at the top, the skirt spread out a little.',
    defaults: { warmth: 2, seasons: ALL },
  },
  pants: {
    label: 'Pants', plural: 'Pants', slot: 'bottom', frame: LONG,
    tip: 'Waist at the top, legs straight and slightly apart.',
    defaults: { warmth: 3, seasons: ALL },
  },
  shorts: {
    label: 'Shorts', plural: 'Shorts', slot: 'bottom', frame: SHORT,
    tip: 'Waist at the top, legs slightly apart.',
    defaults: { warmth: 1, seasons: ['summer'] },
  },
  skirt: {
    label: 'Skirt', plural: 'Skirts', slot: 'bottom', frame: SKIRT,
    tip: 'Waist at the top, spread out a little.',
    defaults: { warmth: 2, seasons: ALL },
  },
  socks: {
    label: 'Socks', plural: 'Socks', slot: 'socks', frame: SMALL,
    tip: 'Both socks side by side, openings at the top, toes pointing the same way.',
    defaults: { warmth: 2, seasons: ALL },
  },
  tights: {
    label: 'Tights', plural: 'Tights', slot: 'socks', frame: LONG,
    tip: 'Waist at the top, legs straight and slightly apart.',
    defaults: { warmth: 3, seasons: COLD },
  },
  shoes: {
    label: 'Shoes', plural: 'Shoes', slot: 'shoes', frame: SHOES,
    tip: 'Stand both shoes next to each other, toes to the lower right. Shoot from the front, slightly above.',
    defaults: { warmth: 2, seasons: ALL },
  },
  heels: {
    label: 'Heels', plural: 'Heels', slot: 'shoes', frame: SHOES,
    tip: 'Stand both shoes next to each other, toes to the lower right. Shoot from the front, slightly above.',
    defaults: { warmth: 2, seasons: ALL },
  },
  flats: {
    label: 'Flats / sandals', plural: 'Flats and sandals', slot: 'shoes', frame: SHOES,
    tip: 'Stand both shoes next to each other, toes to the lower right. Shoot from the front, slightly above.',
    defaults: { warmth: 1, seasons: WARM },
  },
  boots: {
    label: 'Boots', plural: 'Boots', slot: 'shoes', frame: SHOES,
    tip: 'Stand both boots next to each other, toes to the lower right. Shoot from the front, slightly above.',
    defaults: { warmth: 4, seasons: COLD, rainOk: true },
  },
  hat: {
    label: 'Hat', plural: 'Hats', slot: 'head', frame: SMALL,
    tip: 'Seen from above, brim at the bottom.',
    defaults: { warmth: 1, seasons: ['spring', 'summer', 'autumn'] },
  },
  beanie: {
    label: 'Beanie', plural: 'Beanies', slot: 'head', frame: SMALL,
    tip: 'Lay it flat with the opening at the bottom.',
    defaults: { warmth: 4, seasons: COLD },
  },
  handbag: {
    label: 'Handbag', plural: 'Handbags', slot: 'bag', frame: BAG,
    tip: 'Stand it upright, handle or strap at the top.',
    defaults: { warmth: 1, seasons: ALL },
  },
};

/** Worn all year, on their own or under something, so there is no season to choose. */
export const isAllYear = (category: Category): boolean =>
  category === 'tshirt' || category === 'top' || category === 'handbag';

/** The seasons that count for a garment, whatever was stored. */
export const seasonsFor = (category: Category, seasons: readonly Season[]): Season[] =>
  isAllYear(category) ? [...ALL] : [...seasons];

export function defaultDetails(category: Category): GarmentDetails {
  const { warmth, seasons, rainOk = false } = CATEGORY_INFO[category].defaults;
  return {
    name: '', category, seasons: [...seasons], warmth, pattern: 'solid',
    colors: [], rainOk, occasions: [], status: 'available', note: '',
  };
}

export function displayName({ name, category }: Pick<GarmentDetails, 'name' | 'category'>): string {
  return name.trim() || CATEGORY_INFO[category].label;
}
