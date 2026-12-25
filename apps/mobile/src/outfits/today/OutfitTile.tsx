import { spokenName } from '@oevfits/core/outfits/today/names';
import type { Garment } from '@oevfits/core/wardrobe/types';
import { Image } from 'expo-image';
import { useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { radius, useTheme } from '@/theme';

import { FramedGarment, GarmentTile } from '@/wardrobe/FramedGarment';
import { resolveUri } from '@/wardrobe/storage';

import { layOut, touchAreas } from './layout';

type Props = {
  garments: readonly Garment[];
  width: number;
  height: number;
  /** Read before the garments, such as 'Outfit 1 of 4'. */
  title: string;
  /** Without it, the garments cannot be opened, as on a friend's post. */
  onOpen?: (garment: Garment) => void;
  /** Where the pictures are, when not on this phone. */
  uriOf?: (garment: Garment) => { uri: string; thumbnailUri?: string } | null;
  /** Locked in garments get a badge. */
  locked?: ReadonlySet<string>;
  /** A long press locks a garment in, or unlocks it. */
  onLock?: (garment: Garment) => void;
  /** Laid over the tile, such as a badge. Touches pass through to the garments around it. */
  children?: ReactNode;
  /** Round corners. Off where the tile sits inside its own frame, as in a share card. */
  rounded?: boolean;
};

const NOTHING: ReadonlySet<string> = new Set();
const BADGE = 26;

/** A whole outfit on one tile, over the background that was chosen in Settings. Every garment opens its own page. */
export function OutfitTile({
  garments, width, height, title, onOpen, uriOf, locked = NOTHING, onLock, children, rounded = true,
}: Props) {
  const { colors } = useTheme();
  const placed = useMemo(() => layOut(garments, { width, height }), [garments, width, height]);
  const touch = touchAreas(placed);
  const summary = `${title}: ${touch.map(({ garment }) => spokenName(garment)).join(', ')}`;
  return (
    <View style={[styles.tile, rounded && styles.rounded, { width, height }]}>
      <GarmentTile />
      {placed.map(({ garment, area }) => {
        const source = uriOf
          ? uriOf(garment)
          : { uri: resolveUri(garment.photo.cutoutPath), thumbnailUri: resolveUri(garment.photo.thumbnailPath) };
        if (!source) return null;
        return (
          <View key={garment.id} pointerEvents="none" style={[styles.piece, { left: area.left, top: area.top }]}>
            <FramedGarment
              uri={source.uri}
              thumbnailUri={source.thumbnailUri}
              cutout={garment.photo}
              category={garment.category}
              width={area.width}
              tile={false}
            />
          </View>
        );
      })}
      {touch.flatMap(({ garment, area }) =>
        locked.has(garment.id)
          ? [
              <View
                key={`lock-${garment.id}`}
                pointerEvents="none"
                style={[
                  styles.badge,
                  { backgroundColor: colors.accent, left: area.left + area.width - BADGE, top: area.top },
                ]}
              >
                <Image source="sf:lock.fill" tintColor={colors.onAccent} style={styles.icon} />
              </View>,
            ]
          : [],
      )}
      <View accessible accessibilityLabel={summary} style={StyleSheet.absoluteFill} />
      {onOpen ? touch.map(({ garment, area }) => {
        const isLocked = locked.has(garment.id);
        const name = `${spokenName(garment)}${isLocked ? ', locked in' : ''}`;
        return (
          <Pressable
            key={garment.id}
            accessibilityRole="button"
            accessibilityLabel={name}
            accessibilityHint="Opens this garment"
            accessibilityActions={onLock ? [{ name: 'lock', label: isLocked ? 'Unlock' : 'Lock in' }] : undefined}
            onAccessibilityAction={({ nativeEvent }) => {
              if (nativeEvent.actionName === 'lock') onLock?.(garment);
            }}
            onPress={() => onOpen(garment)}
            onLongPress={onLock ? () => onLock(garment) : undefined}
            style={[styles.piece, area]}
          />
        );
      }) : null}
      {children ? (
        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          {children}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { overflow: 'hidden' },
  rounded: { borderRadius: radius.xl, borderCurve: 'continuous' },
  piece: { position: 'absolute' },
  badge: {
    position: 'absolute', width: BADGE, height: BADGE, borderRadius: radius.full,
    alignItems: 'center', justifyContent: 'center',
  },
  icon: { width: 13, height: 13 },
});
