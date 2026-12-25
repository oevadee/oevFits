import { colorName, PATTERN_LABELS, WARMTH_LABELS } from '@oevfits/core/wardrobe/form/labels';

import type { Garment } from '../cloud/closet';

/** What the engine knows about a piece, apart from what its title already says. */
export function PieceFacts({ garment }: { garment: Garment }) {
  return (
    <dl className="facts">
      <dt>Warmth</dt><dd>{WARMTH_LABELS[garment.warmth]}</dd>
      <dt>Pattern</dt><dd>{PATTERN_LABELS[garment.pattern]}</dd>
      {garment.rainOk && <><dt>Rain</dt><dd>Fine in the rain</dd></>}
      {garment.colors.length > 0 && (
        <>
          <dt>Colours</dt>
          <dd className="swatches">
            {garment.colors.map((color, index) => (
              <span key={`${color.hex}-${index}`} className="swatch" role="img" aria-label={colorName(color.hex)} title={colorName(color.hex)} style={{ background: color.hex }} />
            ))}
          </dd>
        </>
      )}
    </dl>
  );
}
