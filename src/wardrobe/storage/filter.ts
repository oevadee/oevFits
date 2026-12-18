import { CATEGORY_INFO } from '../categories';
import type { Category, Garment, Occasion, Season, Status } from '../types';

export type GarmentFilter = {
  category?: Category;
  /** Matches a garment with any of these. Empty means no filter. */
  seasons?: Season[];
  /** Available and laundry when missing or empty. */
  statuses?: Status[];
  /** Every word must appear in the name, note or category. Ignores case and accents. */
  search?: string;
  /** Tagged with this occasion, or with none. Missing means any. */
  occasion?: Occasion | 'untagged';
};

export const DEFAULT_STATUSES: readonly Status[] = ['available', 'laundry'];

// SQLite only ignores case for plain ASCII letters, so the search runs here.
const fold = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ł/g, 'l');

/** The part of the filter that SQL does not handle. */
export function createMatcher({ seasons = [], search = '', occasion }: GarmentFilter) {
  const words = fold(search).split(/\s+/).filter(Boolean);
  return (garment: Garment): boolean => {
    if (occasion === 'untagged' && garment.occasions.length > 0) return false;
    if (occasion && occasion !== 'untagged' && !garment.occasions.includes(occasion)) return false;
    if (seasons.length > 0 && !seasons.some((s) => garment.seasons.includes(s))) return false;
    if (words.length === 0) return true;
    const text = fold(`${garment.name} ${garment.note} ${CATEGORY_INFO[garment.category].label}`);
    return words.every((word) => text.includes(word));
  };
}
