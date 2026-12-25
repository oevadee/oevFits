import type { Garment, Status } from '@oevfits/core/wardrobe/types';
import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { usePhotoState } from '@/sync/ui/usePhotoState';
import { radius, spacing, useTheme } from '@/theme';

import { FramedGarment } from '../FramedGarment';
import { resolveUri } from '../storage';
import { PHOTO_LABELS, spokenName, STATUS_LABELS } from './labels';
import { PhotoPlaceholder } from './PhotoPlaceholder';

type Props = { garment: Garment; width: number; onPress: (garment: Garment) => void; locked?: boolean };

export const GarmentCell = memo(function GarmentCell({ garment, width, onPress, locked = false }: Props) {
  const { colors } = useTheme();
  const { photo, category, status } = garment;
  const state = usePhotoState(photo.thumbnailPath);
  const name = spokenName(garment);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${state === 'here' ? name : `${name}, ${PHOTO_LABELS[state].toLowerCase()}`}${locked ? ', locked in' : ''}`}
      accessibilityHint="Opens the garment"
      onPress={() => onPress(garment)}
      style={({ pressed }) => [styles.cell, { width, opacity: pressed ? 0.6 : 1 }]}
    >
      {state === 'here' ? (
        <FramedGarment
          uri={resolveUri(photo.thumbnailPath)}
          cutout={photo}
          category={category}
          width={width}
          dimmed={status !== 'available'}
        />
      ) : (
        <PhotoPlaceholder category={category} width={width} />
      )}
      {status === 'available' ? null : <StatusTag status={status} />}
      {locked ? (
        <View style={[styles.lock, { backgroundColor: colors.accent }]}>
          <Image source="sf:lock.fill" tintColor={colors.onAccent} style={styles.lockIcon} />
        </View>
      ) : null}
    </Pressable>
  );
});

/** An icon and a word, so the state never depends on the dimming alone. */
function StatusTag({ status }: { status: Exclude<Status, 'available'> }) {
  const { colors } = useTheme();
  return (
    <View style={styles.tagLine}>
      <View style={[styles.tag, { backgroundColor: colors.surface }]}>
        <Image
          source={status === 'laundry' ? 'sf:washer' : 'sf:archivebox'}
          tintColor={colors.text}
          style={styles.icon}
        />
        <Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1.4} style={styles.tagText}>
          {STATUS_LABELS[status]}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden' },
  lock: {
    position: 'absolute', top: spacing.xs + 2, right: spacing.xs + 2, width: 26, height: 26,
    borderRadius: radius.full, alignItems: 'center', justifyContent: 'center',
  },
  lockIcon: { width: 12, height: 12 },
  tagLine: { position: 'absolute', left: spacing.xs, right: spacing.xs, bottom: spacing.xs, alignItems: 'center' },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: '100%',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  tagText: { flexShrink: 1 },
  icon: { width: 14, height: 14 },
});
