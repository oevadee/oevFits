import type { CutoutInstance } from 'garment-cutout';

/** Where an object sits in the photo, so the list makes sense without seeing it. */
export function describeInstance({ bounds, coverage }: CutoutInstance): string {
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  const vertical = y < 1 / 3 ? 'top' : y > 2 / 3 ? 'bottom' : '';
  const horizontal = x < 1 / 3 ? 'left' : x > 2 / 3 ? 'right' : '';
  const place = [vertical, horizontal].filter(Boolean).join(' ') || 'centre';
  return `${place}, ${Math.max(1, Math.round(coverage * 100))}% of the photo`;
}
