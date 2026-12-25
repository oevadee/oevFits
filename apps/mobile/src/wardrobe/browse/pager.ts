import type { Garment } from '@oevfits/core/wardrobe/types';

/** The page that fills most of the view. Stays in range while the list bounces at its ends. */
export function pageAt(offset: number, width: number, count: number): number {
  if (!(width > 0) || count === 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(offset / width)));
}

/**
 * Pages in the order they had when the pager opened, with their current details. A garment that
 * stops matching the filter keeps its page, so marking it as laundry does not make it vanish
 * under the thumb. Only deleted garments go, and archived ones unless the user asked for those.
 */
export function pagesFor(
  order: readonly string[],
  garments: readonly Garment[],
  showArchived: boolean,
): Garment[] {
  const byId = new Map(garments.map((garment) => [garment.id, garment]));
  return order.flatMap((id) => {
    const garment = byId.get(id);
    return garment && (showArchived || garment.status !== 'archived') ? [garment] : [];
  });
}

/**
 * The garment to show: the current one, or when that is gone the next one that is left, or else
 * the previous one. `null` when no page is left.
 */
export function pageToShow(
  order: readonly string[],
  pages: readonly Garment[],
  currentId: string,
): string | null {
  const left = new Set(pages.map((page) => page.id));
  if (left.has(currentId)) return currentId;
  const index = order.indexOf(currentId);
  if (index < 0) return null;
  return (
    order.slice(index + 1).find((id) => left.has(id)) ??
    order.slice(0, index).findLast((id) => left.has(id)) ??
    null
  );
}
