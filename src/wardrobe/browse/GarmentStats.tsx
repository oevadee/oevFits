import { StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components';
import { daysBetween } from '@/outfits/engine';
import { useWearsOf } from '@/ratings/storage';
import { scoreOf, scoreText } from '@/ratings/ui/month';
import { radius, spacing, useTheme } from '@/theme';
import { useCalendarDate } from '@/weather/date';

/** 'Today', 'Tue' within the last week, else '14 Dec'. */
export function shortDay(date: string, today: string): string {
  const days = daysBetween(date, today);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  const when = new Date(`${date}T12:00:00`);
  return days < 7
    ? when.toLocaleDateString('en-GB', { weekday: 'short' })
    : when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** How often a garment was worn, when last, and how its outfits were rated. Nothing until it was worn. */
export function GarmentStats({ garmentId }: { garmentId: string }) {
  const { colors } = useTheme();
  const today = useCalendarDate();
  const { days, loading, error, retry } = useWearsOf(garmentId);
  if (loading && days.length === 0) return null;
  if (error && days.length === 0) {
    return (
      <>
        <Text color="danger">How often you wore it could not be loaded.</Text>
        <Button label="Try again" variant="secondary" onPress={retry} />
      </>
    );
  }
  const scores = days.flatMap(({ rating }) => (rating ? [scoreOf(rating)] : []));
  const average = scores.length > 0 ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null;
  const last = days[0];
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <Stat value={`${days.length}\u00D7`} label="worn" spoken={days.length === 1 ? 'Worn once' : `Worn ${days.length} times`} />
      <View style={[styles.divider, { backgroundColor: colors.line }]} />
      <Stat
        value={last ? shortDay(last.date, today) : '\u2013'}
        label="last worn"
        spoken={last ? `Last worn ${shortDay(last.date, today)}` : 'Not worn yet'}
      />
      <View style={[styles.divider, { backgroundColor: colors.line }]} />
      <Stat
        value={average === null ? '\u2013' : scoreText(Math.round(average * 10) / 10)}
        label="avg score"
        spoken={average === null ? 'No score yet' : `Average score ${scoreText(Math.round(average * 10) / 10)} of 5`}
        accent
      />
    </View>
  );
}

function Stat({ value, label, spoken, accent = false }: { value: string; label: string; spoken: string; accent?: boolean }) {
  return (
    <View accessible accessibilityLabel={spoken} style={styles.stat}>
      <Text color={accent ? 'accent' : 'text'} numberOfLines={1} maxFontSizeMultiplier={1.4} style={styles.value}>
        {value}
      </Text>
      <Text variant="caption" color="textMuted" maxFontSizeMultiplier={1.4} style={styles.label}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderRadius: radius.lg, borderCurve: 'continuous' },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: spacing.xs },
  value: { fontSize: 22, lineHeight: 28, fontWeight: '800' },
  label: { fontWeight: '600' },
  divider: { width: StyleSheet.hairlineWidth, height: 40 },
});
