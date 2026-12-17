import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useBackdrop } from '@/outfits/backdrop/backdrop';
import { BackdropView } from '@/outfits/backdrop/BackdropView';
import { FramedGarment } from '@/wardrobe/FramedGarment';
import { resolveUri } from '@/wardrobe/storage';
import type { Garment } from '@/wardrobe/types';

import { layOut, touchAreas } from './layout';
import { spokenName } from './names';

type Props = {
  garments: readonly Garment[];
  width: number;
  height: number;
  /** Read before the garments, such as 'Outfit 1 of 4'. */
  title: string;
  onOpen: (garment: Garment) => void;
};

/** A whole outfit on one tile, over the background that was chosen in Settings. Every garment opens its own page. */
export function OutfitTile({ garments, width, height, title, onOpen }: Props) {
  const backdrop = useBackdrop();
  const placed = useMemo(() => layOut(garments, { width, height }), [garments, width, height]);
  const touch = touchAreas(placed);
  const summary = `${title}: ${touch.map(({ garment }) => spokenName(garment)).join(', ')}`;
  return (
    <View style={[styles.tile, { width, height }]}>
      <BackdropView backdrop={backdrop} />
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
      <View accessible accessibilityLabel={summary} style={StyleSheet.absoluteFill} />
      {touch.map(({ garment, area }) => (
        <Pressable
          key={garment.id}
          accessibilityRole="button"
          accessibilityLabel={spokenName(garment)}
          accessibilityHint="Opens this garment"
          onPress={() => onOpen(garment)}
          style={[styles.piece, area]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { overflow: 'hidden' },
  piece: { position: 'absolute' },
});
