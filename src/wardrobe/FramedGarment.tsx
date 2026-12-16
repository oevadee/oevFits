import { StyleSheet, View } from 'react-native';

import { CutoutImage } from '@/components';
import { useTheme } from '@/theme';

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
  /** Shown until `uri` has loaded, so a large cutout never starts as an empty area. */
  thumbnailUri?: string;
  /**
   * What keeps dark clothes visible. `full` is a backdrop plus a glow along the outline. The glow
   * is slow to draw, so grids use `backdrop`. The pager uses `glow` over one fixed backdrop.
   */
  halo?: 'full' | 'backdrop' | 'glow';
  accessibilityLabel?: string;
};

/** The only way to show a garment, so that all of a category line up everywhere. */
export function FramedGarment({
  uri,
  cutout,
  category,
  width,
  thumbnailUri,
  halo = 'full',
  accessibilityLabel,
}: Props) {
  const place = placeInFrame(cutout, CATEGORY_INFO[category].frame, width);
  return (
    <View style={{ width, height: width / FRAME_RATIO }}>
      {halo === 'glow' ? null : <FrameBackdrop />}
      <CutoutImage
        exact
        uri={uri}
        placeholderUri={thumbnailUri}
        glow={halo !== 'backdrop'}
        // Fading from the thumbnail to the same picture would make it blink.
        transition={thumbnailUri === undefined ? 150 : 0}
        style={[styles.garment, place]}
        accessibilityLabel={accessibilityLabel}
      />
    </View>
  );
}

/** Soft light that fills its parent and fades out before the edges, so no box shows. */
export function FrameBackdrop() {
  const { colors } = useTheme();
  const halo = colors.cutoutHalo;
  const clear = `${halo.slice(0, 7)}00`;
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundImage: `radial-gradient(ellipse closest-side at center, ${halo} 0%, ${halo} 60%, ${clear} 100%)`,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  garment: { position: 'absolute' },
});
