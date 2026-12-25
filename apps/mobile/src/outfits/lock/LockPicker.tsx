import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { CATEGORIES, type Garment } from '@oevfits/core/wardrobe/types';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { EmptyState, Loading, Screen, Text } from '@/components';
import { spacing } from '@/theme';
import { GarmentCell } from '@/wardrobe/browse/GarmentCell';
import { useGarments } from '@/wardrobe/storage';

import { useLocks } from './store';
import { toggleLock } from './words';

const GAP = spacing.sm;
const AVAILABLE = { statuses: ['available' as const] };

/** Lock in a garment from Today: everything you can wear now, by category. A tap locks it and goes back. */
export function LockPicker() {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const locks = useLocks();
  const { garments, loading, error, retry } = useGarments(AVAILABLE);
  const byId = useMemo(() => new Map(garments.map((garment) => [garment.id, garment])), [garments]);

  const columns = width < 360 || fontScale > 1.3 ? 2 : 3;
  const cellWidth = Math.floor((width - GAP * (columns + 1)) / columns);

  const pick = (garment: Garment) => {
    if (!locks.some(({ id }) => id === garment.id)) toggleLock(garment, locks, byId);
    if (router.canGoBack()) router.back();
  };

  if (loading) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }
  if (garments.length === 0) {
    return (
      <Screen>
        {error ? (
          <EmptyState title="Your clothes could not be loaded" action={{ label: 'Try again', onPress: retry }} />
        ) : (
          <EmptyState title="Nothing to lock in" body="Clothes that are not in the laundry show up here." />
        )}
      </Screen>
    );
  }
  return (
    <Screen scroll padded={false}>
      <Text color="textMuted" style={styles.intro}>
        Every outfit wears what you lock in, and the rest changes. One per kind: a new pair of shoes takes the
        place of the old one.
      </Text>
      {CATEGORIES.map((category) => {
        const own = garments.filter((garment) => garment.category === category);
        if (own.length === 0) return null;
        return (
          <View key={category} style={styles.section}>
            <Text variant="heading" style={styles.heading}>
              {CATEGORY_INFO[category].plural}
            </Text>
            <View style={styles.grid}>
              {own.map((garment) => (
                <GarmentCell key={garment.id} garment={garment} width={cellWidth} onPress={pick} />
              ))}
            </View>
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  section: { gap: spacing.sm, paddingTop: spacing.md },
  heading: { paddingHorizontal: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, paddingHorizontal: GAP },
});
