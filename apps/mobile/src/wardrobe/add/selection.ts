import type { Category } from '@oevfits/core/wardrobe/types';
import type { AnalyzeResult, CutoutInstance, NormalizedRect } from 'garment-cutout';

// Not from '@/camera', which would load the camera itself along with this pure code.
import { guideRegionInPhoto, pickInstances } from '@/camera/guideRegion';

import type { Choice, Source } from './machine';

/** An object left out that is at least this big next to the chosen one is worth a question. */
const RIVAL_SIZE = 0.25;

/**
 * Picks the objects that belong to the garment. The guide shows where to look in a camera photo.
 * A library photo has no guide, so there everything is chosen and several objects always ask.
 */
export function chooseObjects(
  { instances, width, height }: Pick<AnalyzeResult, 'instances' | 'width' | 'height'>,
  source: Source,
  category: Category,
): Choice {
  const all = instances.map(({ id }) => id);
  if (all.length < 2) return { selected: all, certain: true };
  if (source === 'library') return { selected: all, certain: false };

  const region = guideRegionInPhoto(width, height, category);
  const picked = pickInstances(instances, region);
  const chosen = instances.filter(({ id }) => picked.includes(id));
  const largest = Math.max(...chosen.map(({ coverage }) => coverage));
  const hasRival = instances.some(
    (instance) =>
      !picked.includes(instance.id) &&
      instance.coverage >= largest * RIVAL_SIZE &&
      isCentredIn(instance, region),
  );
  return {
    selected: chosen.map(({ id }) => id),
    certain: chosen.length > 0 && chosen.every((instance) => isCentredIn(instance, region)) && !hasRival,
  };
}

function isCentredIn({ bounds }: CutoutInstance, region: NormalizedRect): boolean {
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  return x >= region.x && x <= region.x + region.width && y >= region.y && y <= region.y + region.height;
}
