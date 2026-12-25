import type { WornDay } from '@oevfits/core/ratings/types';
import { SCALES, spokenRating, warmthLabel } from '@oevfits/core/ratings/ui/words';
import type { Garment } from '@oevfits/core/wardrobe/types';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { radius, spacing, useTheme } from '@/theme';
import { describeFeels } from '@/weather';

import { dateInWords } from './dates';
import { scoreOf } from './month';
import { outfitInWords, OutfitPreview } from './OutfitPreview';
import { ScoreRing } from './ScoreRing';

type Props = {
  day: WornDay;
  garments: readonly Garment[];
  today: string;
  onOpen: (date: string) => void;
};

/** One worn day as a card: the outfit, the day, its scores as chips and a ring for the whole. */
export const HistoryRow = memo(function HistoryRow({ day, garments, today, onOpen }: Props) {
  const { colors } = useTheme();
  const { date, weather, rating } = day;
  const title = dateInWords(date, today);
  const spoken = [
    title,
    weather && describeFeels(weather),
    rating ? spokenRating(rating) : 'Not rated',
    outfitInWords(garments),
  ];
  const chip = { backgroundColor: colors.background };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken.filter(Boolean).join('. ')}
      accessibilityHint="Opens this day"
      onPress={() => onOpen(date)}
      style={({ pressed }) => [styles.card, { backgroundColor: colors.surface }, pressed && styles.pressed]}
    >
      <OutfitPreview garments={garments} width={76} height={88} />
      <View style={styles.words}>
        <Text numberOfLines={1}>
          <Text style={styles.title}>{title}</Text>
          {weather ? <Text variant="caption" color="textMuted">{`  ${describeFeels(weather)}`}</Text> : null}
        </Text>
        {garments.length === 0 ? (
          <Text variant="caption" color="textMuted">
            These clothes were deleted
          </Text>
        ) : null}
        <View style={styles.chips}>
          {rating ? (
            <>
              {SCALES.map(({ key, label }) => (
                <Text key={key} variant="caption" style={[styles.chip, chip]}>
                  {`${label} ${rating[key]}`}
                </Text>
              ))}
              <Text variant="caption" color="accent" style={[styles.chip, { backgroundColor: colors.accentSoft }]}>
                {warmthLabel(rating.warmth)}
              </Text>
            </>
          ) : (
            <Text variant="caption" color="textMuted" style={[styles.chip, chip]}>
              Not rated
            </Text>
          )}
        </View>
      </View>
      {rating ? <ScoreRing score={scoreOf(rating)} /> : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    marginHorizontal: spacing.md,
    padding: spacing.sm,
    paddingRight: spacing.md - 2,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
  },
  words: { flex: 1, gap: spacing.xs + 2 },
  title: { fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  chip: {
    fontWeight: '700',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.6 },
});
