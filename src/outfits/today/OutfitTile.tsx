import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FramedGarment, GarmentTile } from '@/wardrobe/FramedGarment';
import { resolveUri } from '@/wardrobe/storage';
import type { Garment } from '@/wardrobe/types';

import { layOut } from './layout';
import { spokenName } from './names';

type Props = {
  garments: readonly Garment[];
  width: number;
  height: number;
  onOpen: (garment: Garment) => void;
};

/** A whole outfit on one calm tile. Every garment opens its own page. */
export function OutfitTile({ garments, width, height, onOpen }: Props) {
  const placed = useMemo(() => layOut(garments, { width, height }), [garments, width, height]);
  return (
    <View style={[styles.tile, { width, height }]}>
      <GarmentTile />
      {placed.map(({ garment, area }) => (
        <View key={garment.id} pointerEvents="none" style={[styles.piece, { left: area.left, top: area.top }]}>
          <FramedGarment
            uri={resolveUri(garment.photo.cutoutPath)}
            thumbnailUri={resolveUri(garment.photo.thumbnailPath)}
            cutout={garment.photo}
            category={garment.category}
            width={area.width}
            tile={false}
          />
        </View>
      ))}
      {placed.map(({ garment, touch }) => (
        <Pressable
          key={garment.id}
          accessibilityRole="button"
          accessibilityLabel={spokenName(garment)}
          accessibilityHint="Opens this garment"
          onPress={() => onOpen(garment)}
          style={[styles.piece, touch]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { overflow: 'hidden' },
  piece: { position: 'absolute' },
});
