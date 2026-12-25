import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import type { Category, Garment, Occasion, Season, Status } from '@oevfits/core/wardrobe/types';

export type GarmentFilter = {
  category?: Category;
  /** Matches a garment with any of these. Empty means no filter. */
  seasons?: Season[];
  /** Available and laundry when missing or empty. */
  statuses?: readonly Status[];
  /** Every word must appear in the name, note or category. Ignores case and accents. */
  search?: string;
  /** Tagged with this occasion, or with none. Missing means any. */
  occasion?: Occasion | 'untagged';
};

export const DEFAULT_STATUSES: readonly Status[] = ['available', 'laundry'];

// SQLite only ignores case for plain ASCII letters, so the search runs here.
const fold = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ł/g, 'l');

const wordsOf = (search: string) => fold(search).split(/\s+/).filter(Boolean);

/** False when SQL alone can apply the filter, so `createMatcher` would let every garment through. */
export function needsMatcher({ seasons = [], search = '', occasion }: GarmentFilter): boolean {
  return occasion !== undefined || seasons.length > 0 || wordsOf(search).length > 0;
}

/** The part of the filter that SQL does not handle. */
export function createMatcher({ seasons = [], search = '', occasion }: GarmentFilter) {
  const words = wordsOf(search);
  return (garment: Garment): boolean => {
    if (occasion === 'untagged' && garment.occasions.length > 0) return false;
    if (occasion && occasion !== 'untagged' && !garment.occasions.includes(occasion)) return false;
    if (seasons.length > 0 && !seasons.some((s) => garment.seasons.includes(s))) return false;
    if (words.length === 0) return true;
    const text = fold(`${garment.name} ${garment.note} ${CATEGORY_INFO[garment.category].label}`);
    return words.every((word) => text.includes(word));
  };
}
