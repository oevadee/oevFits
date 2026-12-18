import { ScrollView, StyleSheet, View } from 'react-native';

import { Chip, Text } from '@/components';
import { OCCASION_LABELS, useOccasionsEnabled } from '@/profile/occasions';
import { spacing } from '@/theme';
import { OCCASIONS, type Occasion } from '@/wardrobe/types';

import { setOccasion } from './occasion';

/** Today's occasion, above the outfits. Only while occasions are on. All is every garment. */
export function OccasionBar({ date, occasion }: { date: string; occasion: Occasion | null }) {
  const on = useOccasionsEnabled();
  if (!on) return null;
  return (
    <View style={styles.bar}>
      <Text variant="caption" color="textMuted">Occasion</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Chip
          label="All"
          accessibilityLabel="All occasions"
          selected={occasion === null}
          onPress={() => setOccasion(date, null)}
        />
        {OCCASIONS.map((item) => (
          <Chip
            key={item}
            label={OCCASION_LABELS[item]}
            selected={occasion === item}
            onPress={() => setOccasion(date, occasion === item ? null : item)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: spacing.md, gap: spacing.xs },
  chips: { gap: spacing.sm },
});
