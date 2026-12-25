import { OCCASIONS, type Occasion } from '@oevfits/core/wardrobe/types';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Chip } from '@/components';
import { OCCASION_LABELS, useOccasionsEnabled } from '@/profile/occasions';
import { spacing } from '@/theme';

import { setOccasion } from './occasion';

/**
 * One row above the outfits: the weather pill first, then today's occasion while occasions are on.
 * All is every garment. The row scrolls sideways when it does not fit.
 */
export function OccasionBar({ date, occasion, lead, showOccasions = true }: {
  date: string;
  occasion: Occasion | null;
  /** Shown before the chips, such as the weather. */
  lead?: ReactNode;
  showOccasions?: boolean;
}) {
  const on = useOccasionsEnabled() && showOccasions;
  if (!on && !lead) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={on ? 'Weather and occasion' : undefined}
      style={styles.row}
      contentContainerStyle={styles.chips}
    >
      {lead}
      {on ? (
        <>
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
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexGrow: 0 },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.md, alignItems: 'center' },
});
