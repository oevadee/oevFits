import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { minTouch, radius, spacing, useTheme, type Colors } from '@/theme';

import type { WornDay } from '../types';
import { dayTitle, monthTitle, scoreOf, scoreText, weeksOf } from './month';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

type Props = {
  month: string;
  days: readonly WornDay[];
  today: string;
  onOpen: (date: string) => void;
  onMonth: (step: -1 | 1) => void;
  /** False on the current month: there is nothing worn ahead of today. */
  canGoNext: boolean;
};

/** How a day looks: the higher the score, the stronger the theme colour. */
function look(day: WornDay | undefined, colors: Colors): { fill: string; ink: keyof Colors } {
  if (!day) return { fill: 'transparent', ink: 'text' };
  // Worn but not rated: an outline, set below.
  if (!day.rating) return { fill: 'transparent', ink: 'text' };
  const score = scoreOf(day.rating);
  if (score >= 4.5) return { fill: colors.accent, ink: 'onAccent' };
  if (score >= 3.5) return { fill: colors.accentSoft, ink: 'text' };
  return { fill: colors.line, ink: 'text' };
}

/** A month of worn days, coloured by how they were rated. A worn day opens its page. */
export const MonthCalendar = memo(function MonthCalendar({ month, days, today, onOpen, onMonth, canGoNext }: Props) {
  const { colors } = useTheme();
  const byDate = new Map(days.map((day) => [day.date, day]));
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={styles.title}>
          {monthTitle(month)}
        </Text>
        <Arrow icon="chevron.left" label="Previous month" onPress={() => onMonth(-1)} />
        <Arrow icon="chevron.right" label="Next month" disabled={!canGoNext} onPress={() => onMonth(1)} />
      </View>
      <View style={styles.week} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {WEEKDAYS.map((letter, index) => (
          <Text key={index} variant="caption" color="textMuted" style={styles.weekday}>
            {letter}
          </Text>
        ))}
      </View>
      {weeksOf(month).map((week, row) => (
        <View key={row} style={styles.week}>
          {week.map((date, place) => {
            if (!date) return <View key={place} style={styles.cell} />;
            const day = byDate.get(date);
            const { fill, ink } = look(day, colors);
            const isToday = date === today;
            const number = (
              <Text
                style={[styles.number, { color: colors[ink] }, day && styles.bold]}
                maxFontSizeMultiplier={1.3}
              >
                {Number(date.slice(8))}
              </Text>
            );
            const ring = isToday
              ? { borderColor: colors.accentText, borderWidth: 2 }
              : day && !day.rating
                ? { borderColor: colors.textMuted, borderWidth: 1.5, borderStyle: 'dashed' as const }
                : null;
            if (!day) {
              return (
                <View
                  key={place}
                  accessible={isToday}
                  accessibilityLabel={isToday ? 'Today, nothing worn yet' : undefined}
                  style={[styles.cell, styles.day, ring, date > today && styles.ahead]}
                >
                  {number}
                </View>
              );
            }
            const score = day.rating ? `score ${scoreText(scoreOf(day.rating))}` : 'not rated';
            return (
              <Pressable
                key={place}
                accessibilityRole="button"
                accessibilityLabel={`${dayTitle(date)}, ${score}`}
                onPress={() => onOpen(date)}
                style={({ pressed }) => [styles.cell, styles.day, { backgroundColor: fill }, ring, pressed && styles.pressed]}
              >
                {number}
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text variant="caption" color="textMuted">Lower</Text>
        {[colors.line, colors.accentSoft, colors.accent].map((fill) => (
          <View key={fill} style={[styles.swatch, { backgroundColor: fill }]} />
        ))}
        <Text variant="caption" color="textMuted">Higher score</Text>
      </View>
    </View>
  );
});

function Arrow({ icon, label, disabled = false, onPress }: { icon: string; label: string; disabled?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, { opacity: disabled ? 0.3 : pressed ? 0.6 : 1 }]}
    >
      <Image source={`sf:${icon}`} tintColor={colors.accentText} style={styles.arrowIcon} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderCurve: 'continuous', padding: spacing.sm + 4, gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.xs },
  title: { flex: 1, fontWeight: '700' },
  arrow: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  arrowIcon: { width: 14, height: 18 },
  week: { flexDirection: 'row', gap: spacing.xs },
  weekday: { flex: 1, textAlign: 'center', fontWeight: '700' },
  cell: { flex: 1, minHeight: minTouch },
  day: { borderRadius: radius.md, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 15 },
  bold: { fontWeight: '700' },
  ahead: { opacity: 0.5 },
  pressed: { opacity: 0.6 },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.xs, marginTop: spacing.xs },
  swatch: { width: 14, height: 14, borderRadius: 4 },
});
