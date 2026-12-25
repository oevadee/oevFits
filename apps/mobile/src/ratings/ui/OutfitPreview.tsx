import { spokenName } from '@oevfits/core/outfits/today/names';
import type { Garment } from '@oevfits/core/wardrobe/types';
import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { layOut } from '@/outfits/today/layout';
import { FramedGarment, GarmentTile } from '@/wardrobe/FramedGarment';
import { resolveUri } from '@/wardrobe/storage';

type Props = {
  /** The same array as long as nothing changes, or every row of a list draws again. */
  garments: readonly Garment[];
  width: number;
  height: number;
  /** When the clothes could not be shown, so that nobody hears they were deleted. */
  label?: string;
};

export const outfitInWords = (garments: readonly Garment[]): string =>
  garments.length > 0 ? garments.map(spokenName).join(', ') : 'These clothes were deleted';

/** A small picture of an outfit, from the thumbnails only, so a long list stays light. */
export const OutfitPreview = memo(function OutfitPreview({ garments, width, height, label }: Props) {
  const placed = useMemo(() => layOut(garments, { width, height }), [garments, width, height]);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label ?? outfitInWords(garments)}
      style={[styles.tile, { width, height }]}
    >
      <GarmentTile />
      {placed.map(({ garment, area }) => (
        <View key={garment.id} pointerEvents="none" style={[styles.piece, { left: area.left, top: area.top }]}>
          <FramedGarment
            uri={resolveUri(garment.photo.thumbnailPath)}
            cutout={garment.photo}
            category={garment.category}
            width={area.width}
            tile={false}
          />
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  tile: { overflow: 'hidden' },
  piece: { position: 'absolute' },
});
