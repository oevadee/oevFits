import { CATEGORY_INFO, displayName } from '@oevfits/core/wardrobe/categories';
import { colorName } from '@oevfits/core/wardrobe/form/labels';
import type { Garment } from '@oevfits/core/wardrobe/types';

/** The words a garment can be found by: its name, its category and its colours. */
function wordsOf(garment: Garment): string {
  const { label, plural } = CATEGORY_INFO[garment.category];
  return [displayName(garment), label, plural, ...garment.colors.map(({ hex }) => colorName(hex)), garment.note]
    .join(' ')
    .toLowerCase();
}

/** The garments that have every typed word somewhere in their words. An empty search keeps all. */
export function searchGarments(garments: Garment[], typed: string): Garment[] {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return garments;
  return garments.filter((garment) => {
    const haystack = wordsOf(garment);
    return words.every((word) => haystack.includes(word));
  });
}
