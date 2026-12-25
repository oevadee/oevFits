import { CATEGORY_INFO } from '../../wardrobe/categories';
import type { Category } from '../../wardrobe/types';

const SPECIAL: Partial<Record<Category, string>> = { tshirt: 'T-shirt', flats: 'flats' };

/** "No heels to match." or "No heels or handbag to match." Null when nothing is missing. */
export function missingLine(missing: readonly Category[]): string | null {
  if (missing.length === 0) return null;
  const names = missing.map((category) => SPECIAL[category] ?? CATEGORY_INFO[category].label.toLowerCase());
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
  return `No ${list} to match.`;
}
