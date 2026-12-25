import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { FRAME_RATIO, placeInFrame } from '@oevfits/core/wardrobe/framing';
import type { Category } from '@oevfits/core/wardrobe/types';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { radius, useTheme } from '@/theme';


type Props = {
  uri: string;
  /** Size of the full cutout in px, also when `uri` is the thumbnail. */
  cutout: { width: number; height: number };
  category: Category;
  /** Width of the area in points. Its height follows from FRAME_RATIO. */
  width: number;
  /** Shown until `uri` has loaded, so a large cutout never starts as an empty area. */
  thumbnailUri?: string;
  /** Turn off when the garment already lies on a `GarmentTile`, as in the pager. */
  tile?: boolean;
  /** Fades the garment. Say why in words as well. */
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
  return (
    <View style={{ width, height: width / FRAME_RATIO }}>
      {tile ? <GarmentTile /> : null}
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
          dimmed && styles.dimmed,
        ]}
      />
    </View>
  );
}

/** Fills its parent with the colour theme's tile, on which both black and white clothes stand out. */
export function GarmentTile() {
  const { colors } = useTheme();
  return <View style={[StyleSheet.absoluteFill, styles.tile, { backgroundColor: colors.garmentTile }]} />;
}

const styles = StyleSheet.create({
  tile: { borderRadius: radius.md, borderCurve: 'continuous' },
  garment: { position: 'absolute' },
  dimmed: { opacity: 0.45 },
});
