import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { FRAME_RATIO, placeInFrame } from '@oevfits/core/wardrobe/framing';
import type { Category } from '@oevfits/core/wardrobe/types';
import { memo } from 'react';
import Svg, { G, Path } from 'react-native-svg';

import { palettes } from '@/theme';

import { OUTLINES } from './outlines';

// In points, at FULL_SIZE and wider. Small drawings, as in the category picker, get thinner lines.
const FULL_SIZE = 200;
const MIN_WEIGHT = 0.5;
const SHAPE_WIDTH = 2.5;
const DETAIL_WIDTH = 1.25;
const CASING = 1.25;

type Props = {
  category: Category;
  /** Size of the guide area. Its proportions should be FRAME_RATIO, as in the wardrobe. */
  width: number;
  height: number;
  color: string;
};

/** Shows where a garment goes, in the place where the wardrobe will show it. Purely visual. */
export const GuideOutline = memo(function GuideOutline({ category, width, height, color }: Props) {
  const outline = OUTLINES[category];
  const areaWidth = Math.min(width, height * FRAME_RATIO);
  const place = placeInFrame(outline, CATEGORY_INFO[category].frame, areaWidth);
  const scale = place.width / outline.width;
  const weight = Math.max(MIN_WEIGHT, Math.min(1, areaWidth / FULL_SIZE)) / scale;
  const left = (width - areaWidth) / 2 + place.left;
  const top = (height - areaWidth / FRAME_RATIO) / 2 + place.top;

  const second =
    outline.shift === undefined ? `translate(${outline.width} 0) scale(-1 1)` : `translate(${outline.shift} 0)`;
  const parts = outline.whole ? [''] : ['', second];

  // The dark casing keeps the light line visible over white sheets. It goes below every line,
  // also below the other half's, so that it never cuts one.
  const layers = [
    { key: 'casing', stroke: palettes.dark.background, opacity: 0.6, extra: CASING * 2 },
    { key: 'line', stroke: color, opacity: 1, extra: 0 },
  ];

  return (
    <Svg width={width} height={height} pointerEvents="none" accessible={false} accessibilityElementsHidden>
      <G transform={`translate(${left} ${top}) scale(${scale})`}>
        {layers.map(({ key, stroke, opacity, extra }) => (
          <G key={key} stroke={stroke} opacity={opacity} fill="none" strokeLinecap="round" strokeLinejoin="round">
            {parts.map((transform) => (
              <G key={transform} transform={transform || undefined}>
                {outline.detail ? <Path d={outline.detail} strokeWidth={(DETAIL_WIDTH + extra) * weight} /> : null}
                <Path d={outline.shape} strokeWidth={(SHAPE_WIDTH + extra) * weight} />
              </G>
            ))}
          </G>
        ))}
      </G>
    </Svg>
  );
});
