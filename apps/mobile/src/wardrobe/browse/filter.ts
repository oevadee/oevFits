import { toggled } from '@oevfits/core/wardrobe/form/details';
import {
  CATEGORIES, OCCASIONS, SEASONS, STATUSES, type Category, type Occasion, type Season, type Status,
} from '@oevfits/core/wardrobe/types';

import type { GarmentFilter } from '../storage';

export type WardrobeFilter = {
  /** `null` is every category. */
  category: Category | null;
  /** Empty is every season. */
  seasons: Season[];
  /** Never empty. */
  statuses: Status[];
  /** `null` is any. Only offered while occasions are on. */
  occasion: Occasion | 'untagged' | null;
};

/** What is in use. Archived clothes show only when asked for. */
const IN_USE: readonly Status[] = ['available', 'laundry'];

export const NO_FILTER: WardrobeFilter = { category: null, seasons: [], statuses: [...IN_USE], occasion: null };

export function toggleSeason(filter: WardrobeFilter, season: Season): WardrobeFilter {
  return { ...filter, seasons: toggled(SEASONS, filter.seasons, season) };
}

/** Switching off the last status goes back to the normal ones: showing nothing helps nobody. */
export function toggleStatus(filter: WardrobeFilter, status: Status): WardrobeFilter {
  const statuses = toggled(STATUSES, filter.statuses, status);
  return { ...filter, statuses: statuses.length > 0 ? statuses : [...IN_USE] };
}

function hasUsualStatuses({ statuses }: WardrobeFilter): boolean {
  return statuses.length === IN_USE.length && IN_USE.every((status) => statuses.includes(status));
}

/** How many of season and status differ from normal. The category has its own chips. */
export function activeFilters(filter: WardrobeFilter): number {
  return Number(filter.seasons.length > 0) + Number(!hasUsualStatuses(filter)) + Number(filter.occasion !== null);
}

export function toQuery({ category, seasons, statuses, occasion }: WardrobeFilter): GarmentFilter {
  return { category: category ?? undefined, seasons, statuses, occasion: occasion ?? undefined };
}

export type FilterParams = { category?: string; seasons?: string; statuses?: string; occasion?: string };

/** For a route. Only what differs from `NO_FILTER`, to keep it short. */
export function toParams(filter: WardrobeFilter): FilterParams {
  return {
    ...(filter.category && { category: filter.category }),
    ...(filter.seasons.length > 0 && { seasons: filter.seasons.join(',') }),
    ...(!hasUsualStatuses(filter) && { statuses: filter.statuses.join(',') }),
    ...(filter.occasion && { occasion: filter.occasion }),
  };
}

/** Ignores anything unknown, because a link can contain any text. */
export function fromParams({ category, seasons, statuses, occasion }: FilterParams): WardrobeFilter {
  const pick = <T extends string>(all: readonly T[], list = '') => {
    const values = list.split(',');
    return all.filter((item) => values.includes(item));
  };
  const chosen = pick(STATUSES, statuses);
  return {
    category: CATEGORIES.find((item) => item === category) ?? null,
    seasons: pick(SEASONS, seasons),
    statuses: chosen.length > 0 ? chosen : [...IN_USE],
    occasion: occasion === 'untagged' ? 'untagged' : (OCCASIONS.find((item) => item === occasion) ?? null),
  };
}
