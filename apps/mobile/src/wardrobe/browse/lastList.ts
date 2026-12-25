import type { Garment } from '@oevfits/core/wardrobe/types';

import { toParams, type WardrobeFilter } from './filter';

// The list on screen when a garment was tapped. With it the pager is complete in its first frame;
// reading the database again would show an empty screen during the opening animation.
let last: { key: string; garments: Garment[] } | null = null;

const keyOf = (filter: WardrobeFilter) => JSON.stringify(toParams(filter));

export function rememberList(filter: WardrobeFilter, garments: Garment[]): void {
  last = { key: keyOf(filter), garments };
}

/** `null` unless it is the list for this filter and contains this garment. */
export function recallList(filter: WardrobeFilter, id: string): Garment[] | null {
  if (last?.key !== keyOf(filter)) return null;
  return last.garments.some((garment) => garment.id === id) ? last.garments : null;
}
