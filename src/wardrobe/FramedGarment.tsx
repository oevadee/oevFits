import { View } from 'react-native';

import { CutoutImage } from '@/components';

import { CATEGORY_INFO } from './categories';
import { FRAME_RATIO, placeInFrame } from './framing';
import type { Category } from './types';

type Props = {
  uri: string;
  /** Size of the full cutout in px, also when `uri` is the thumbnail. */
  cutout: { width: number; height: number };
  category: Category;
  /** Width of the area in points. Its height follows from FRAME_RATIO. */
  width: number;
  accessibilityLabel?: string;
};

/** The only way to show a garment, so that all of a category line up everywhere. */
export function FramedGarment({ uri, cutout, category, width, accessibilityLabel }: Props) {
  const place = placeInFrame(cutout, CATEGORY_INFO[category].frame, width);
  return (
    <View style={{ width, height: width / FRAME_RATIO }}>
      <View style={{ position: 'absolute', ...place }}>
        <CutoutImage uri={uri} style={{ width: place.width, height: place.height }} accessibilityLabel={accessibilityLabel} />
      </View>
    </View>
  );
}
