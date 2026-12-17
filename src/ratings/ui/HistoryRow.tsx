import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { spacing } from '@/theme';
import type { Garment } from '@/wardrobe/types';
import { describeFeels } from '@/weather';

import type { WornDay } from '../types';
import { dateInWords } from './dates';
import { outfitInWords, OutfitPreview } from './OutfitPreview';
import { ratingParts, spokenRating } from './words';

type Props = {
  day: WornDay;
  garments: readonly Garment[];
  today: string;
  onOpen: (date: string) => void;
};

export const HistoryRow = memo(function HistoryRow({ day, garments, today, onOpen }: Props) {
  const { date, weather, rating } = day;
  const title = dateInWords(date, today);
  const spoken = [
    title,
    weather && describeFeels(weather),
    rating ? spokenRating(rating) : 'Not rated',
    outfitInWords(garments),
  ];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken.filter(Boolean).join('. ')}
      accessibilityHint="Opens this day"
      onPress={() => onOpen(date)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <OutfitPreview garments={garments} width={88} height={104} />
      <View style={styles.words}>
        <Text style={styles.title}>{title}</Text>
        {weather ? (
          <Text variant="caption" color="textMuted">
            {describeFeels(weather)}
          </Text>
        ) : null}
        {garments.length === 0 ? (
          <Text variant="caption" color="textMuted">
            These clothes were deleted
          </Text>
        ) : null}
        <Text variant="caption" color={rating ? 'text' : 'textMuted'}>
          {rating ? ratingParts(rating).join(' \u00B7 ') : 'Not rated'}
        </Text>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  words: { flex: 1, gap: spacing.xs },
  title: { fontWeight: '600' },
  pressed: { opacity: 0.6 },
});
