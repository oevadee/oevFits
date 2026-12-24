import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { Button, EmptyState, Screen, Text } from '@/components';
import { useMonthDays, useWornDays } from '@/ratings/storage';
import { radius, spacing, useTheme } from '@/theme';
import { useCalendarDate } from '@/weather/date';

import type { WornDay } from '../types';
import { HistoryRow } from './HistoryRow';
import { MonthCalendar } from './MonthCalendar';
import { addMonths, monthOf, scoreText, statsOf, streakOf } from './month';
import { useGarmentsOf } from './useGarmentsOf';

export function HistoryScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const today = useCalendarDate();
  const { days, loading, error, retry, loadMore } = useWornDays();
  const { garmentsOf, status: clothes, retry: reloadClothes } = useGarmentsOf();
  const open = useCallback(
    (date: string) => router.navigate({ pathname: '/day/[date]', params: { date } }),
    [router],
  );

  if (days.length === 0 || clothes !== 'ready') {
    return (
      <Screen>
        {error || clothes === 'failed' ? (
          <EmptyState
            title="Your history could not be loaded"
            action={{ label: 'Try again', onPress: clothes === 'failed' ? reloadClothes : retry }}
          />
        ) : loading || clothes === 'loading' ? (
          <ActivityIndicator color={colors.textMuted} accessibilityLabel="Loading your history" style={styles.fill} />
        ) : (
          <EmptyState
            title="Nothing worn yet"
            body="Choose an outfit on Today, and the day appears here with how it felt."
            action={{ label: 'Go to Today', onPress: () => router.navigate('/') }}
          />
        )}
      </Screen>
    );
  }
  return (
    <FlatList
      testID="history"
      data={days}
      keyExtractor={({ wearId }) => wearId}
      renderItem={({ item }) => <HistoryRow day={item} garments={garmentsOf(item)} today={today} onOpen={open} />}
      contentInsetAdjustmentBehavior="automatic"
      initialNumToRender={8}
      windowSize={7}
      onEndReachedThreshold={1}
      onEndReached={loadMore}
      ListHeaderComponent={<Overview days={days} today={today} onOpen={open} />}
      ItemSeparatorComponent={Gap}
      ListFooterComponent={
        error ? <Button label="Load earlier days" variant="quiet" onPress={retry} /> : undefined
      }
      style={[styles.fill, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.list}
    />
  );
}

const Gap = () => <View style={styles.gap} />;

/** Above the list: the month in numbers, its calendar, then the heading of the list. */
function Overview({ days, today, onOpen }: { days: readonly WornDay[]; today: string; onOpen: (date: string) => void }) {
  const [month, setMonth] = useState(() => monthOf(today));
  const shown = useMonthDays(month);
  const inMonth = useMemo(() => shown.days.filter(({ date }) => date.startsWith(month)), [shown.days, month]);
  const stats = statsOf(inMonth);
  // The streak runs up to today, whatever month is on screen.
  const streak = streakOf(days, today);
  const current = month >= monthOf(today);
  return (
    <View style={styles.overview}>
      <View style={styles.stats}>
        <Stat value={String(stats.worn)} label={current ? 'fits this month' : 'fits that month'} />
        <Stat value={stats.average === null ? '\u2013' : scoreText(stats.average)} label="average score" spoken={stats.average === null ? 'no average score yet' : undefined} />
        <Stat value={String(streak)} label={streak === 1 ? 'day streak' : 'days streak'} strong icon={streak > 0 ? 'flame' : undefined} />
      </View>
      {shown.error ? (
        <>
          <Text color="danger" accessibilityRole="alert">
            This month could not be loaded.
          </Text>
          <Button label="Try again" variant="secondary" onPress={shown.retry} />
        </>
      ) : null}
      <MonthCalendar
        month={month}
        days={inMonth}
        today={today}
        onOpen={onOpen}
        onMonth={(step) => setMonth((now) => addMonths(now, step))}
        canGoNext={!current}
      />
      <Text variant="heading" style={styles.recent}>
        Recent
      </Text>
    </View>
  );
}

function Stat({ value, label, spoken, strong = false, icon }: {
  value: string; label: string; spoken?: string; strong?: boolean; icon?: string;
}) {
  const { colors } = useTheme();
  const ink = strong ? 'onAccent' : 'text';
  return (
    <View
      accessible
      accessibilityLabel={spoken ?? `${value} ${label}`}
      style={[styles.stat, { backgroundColor: strong ? colors.accent : colors.surface }]}
    >
      <View style={styles.statTop}>
        <Text color={ink} style={styles.statValue} maxFontSizeMultiplier={1.4}>
          {value}
        </Text>
        {icon ? <Image source={`sf:${icon}`} tintColor={colors[ink]} style={styles.statIcon} /> : null}
      </View>
      <Text variant="caption" color={strong ? 'onAccent' : 'textMuted'} style={styles.statLabel} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingTop: spacing.sm, paddingBottom: spacing.lg },
  gap: { height: spacing.sm + 2 },
  overview: { paddingHorizontal: spacing.md, gap: spacing.sm + 4, paddingBottom: spacing.sm + 2 },
  stats: { flexDirection: 'row', gap: spacing.sm + 2 },
  stat: { flex: 1, borderRadius: radius.lg, borderCurve: 'continuous', padding: spacing.sm + 4, gap: spacing.xs, justifyContent: 'space-between' },
  statTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  statValue: { fontSize: 26, lineHeight: 30, fontWeight: '800' },
  statIcon: { width: 18, height: 20 },
  statLabel: { fontWeight: '600' },
  recent: { fontWeight: '800', marginTop: spacing.sm },
});
