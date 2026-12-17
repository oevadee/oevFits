import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBackdrop } from '@/backdrop/backdrop';
import { BackdropView } from '@/backdrop/BackdropView';
import { radius, useTheme } from '@/theme';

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
  /** Turn off when the garment already lies on a `GarmentTile`, as in the pager. 'plain' is without the chosen background. */
  tile?: boolean | 'plain';
  /** Fades the garment, and a scene behind it too, or that would shine through. Say why in words as well. */
  dimmed?: boolean;
  /** Drawn on the tile, behind the garment. */
  behind?: ReactNode;
  accessibilityLabel?: string;
};

/** The only way to show a garment, so that all of a category line up everywhere. */
export function FramedGarment({
  uri,
  cutout,
  category,
  width,
  thumbnailUri,
  tile = true,
  dimmed = false,
  behind,
  accessibilityLabel,
}: Props) {
  const hasScene = useBackdrop().scene !== undefined && tile === true;
  return (
    <View style={[{ width, height: width / FRAME_RATIO }, dimmed && hasScene && styles.dimmed]}>
      {tile ? <GarmentTile plain={tile === 'plain'} /> : null}
      {behind}
      <Image
        source={{ uri }}
        placeholder={thumbnailUri === undefined ? undefined : { uri: thumbnailUri }}
        contentFit="contain"
        placeholderContentFit="contain"
        recyclingKey={uri}
        // Fading from the thumbnail to the same picture would make it blink.
        transition={thumbnailUri === undefined ? 150 : 0}
        accessible={accessibilityLabel !== undefined}
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
        style={[
          styles.garment,
          placeInFrame(cutout, CATEGORY_INFO[category].frame, width),
          dimmed && !hasScene && styles.dimmed,
        ]}
      />
    </View>
  );
}

/**
 * Fills its parent with the background that was chosen in Settings. `plain` is for where the clothes
 * themselves are judged, or missing: the one colour on which both black and white stand out.
 */
export function GarmentTile({ plain = false }: { plain?: boolean }) {
  const { colors } = useTheme();
  const backdrop = useBackdrop();
  if (!plain) return <BackdropView backdrop={backdrop} />;
  return <View style={[StyleSheet.absoluteFill, styles.tile, { backgroundColor: colors.garmentTile }]} />;
}

const styles = StyleSheet.create({
  tile: { borderRadius: radius.md },
  garment: { position: 'absolute' },
  dimmed: { opacity: 0.45 },
});
