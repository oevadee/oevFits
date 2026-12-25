import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { FRAME_RATIO } from '@oevfits/core/wardrobe/framing';
import type { Category } from '@oevfits/core/wardrobe/types';
import type { CutoutInstance, NormalizedRect } from 'garment-cutout';


/** Width divided by height of the preview and of the photo, in portrait. */
export const PHOTO_RATIO = 3 / 4;

/** Like `CutoutInstance.bounds`: in 0..1 units of the photo, origin at the top left. */
export type GuideRegion = NormalizedRect & {
  /** How many separate objects one garment can consist of: two for a pair of shoes or socks. */
  maxObjects: number;
};

/** At least this share of an object's bounds must lie in the guide. */
const MIN_INSIDE = 0.5;
/** Smaller than this share of the guide is a label, a button or dust. */
const MIN_COVERAGE = 0.03;
/** Laid down as two separate objects. */
const PAIRS: ReadonlySet<Category> = new Set<Category>(['shoes', 'socks']);
/** The second shoe is about as big as the first. Anything much smaller is something else. */
const MIN_PARTNER = 0.4;

/** The largest area of FRAME_RATIO that fits, centred. The preview and the photo both use it. */
export function guideArea(width: number, height: number) {
  const areaWidth = Math.min(width, height * FRAME_RATIO);
  const areaHeight = areaWidth / FRAME_RATIO;
  return {
    left: (width - areaWidth) / 2,
    top: (height - areaHeight) / 2,
    width: areaWidth,
    height: areaHeight,
  };
}

/** Where the guide for a category was in an upright photo of this size. */
export function guideRegionInPhoto(photoWidth: number, photoHeight: number, category: Category): GuideRegion {
  const maxObjects = PAIRS.has(category) ? 2 : 1;
  if (!(photoWidth > 0 && photoHeight > 0)) return { x: 0, y: 0, width: 1, height: 1, maxObjects };
  const area = guideArea(photoWidth, photoHeight);
  const { frame } = CATEGORY_INFO[category];
  return {
    x: (area.left + frame.x * area.width) / photoWidth,
    y: (area.top + frame.y * area.height) / photoHeight,
    width: (frame.width * area.width) / photoWidth,
    height: (frame.height * area.height) / photoHeight,
    maxObjects,
  };
}

function shareInside(bounds: NormalizedRect, region: NormalizedRect): number {
  const overlap = (start: number, size: number, otherStart: number, otherSize: number) =>
    Math.max(0, Math.min(start + size, otherStart + otherSize) - Math.max(start, otherStart));
  const area = bounds.width * bounds.height;
  if (!(area > 0)) return 0;
  return (
    (overlap(bounds.x, bounds.width, region.x, region.width) *
      overlap(bounds.y, bounds.height, region.y, region.height)) /
    area
  );
}

/** The ids to preselect, largest first. Only empty when nothing was detected. */
export function pickInstances(instances: CutoutInstance[], region: GuideRegion): number[] {
  // The id breaks ties, so the result never depends on the input order.
  const bySize = [...instances].sort((a, b) => b.coverage - a.coverage || a.id - b.id);
  const minCoverage = MIN_COVERAGE * region.width * region.height;
  const inside = bySize.filter(
    ({ bounds, coverage }) => coverage >= minCoverage && shareInside(bounds, region) >= MIN_INSIDE,
  );
  const largest = inside[0] ?? bySize[0];
  if (!largest) return [];
  const partners = inside.filter(
    ({ id, coverage }) => id !== largest.id && coverage >= largest.coverage * MIN_PARTNER,
  );
  return [largest, ...partners].slice(0, region.maxObjects).map(({ id }) => id);
}
