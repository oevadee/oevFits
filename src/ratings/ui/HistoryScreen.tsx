import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, FlatList, StyleSheet } from 'react-native';

import { Button, EmptyState, Screen } from '@/components';
import { useWornDays } from '@/ratings/storage';
import { spacing, useTheme } from '@/theme';
import { useCalendarDate } from '@/weather/date';

import { HistoryRow } from './HistoryRow';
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
      ListFooterComponent={
        error ? <Button label="Load earlier days" variant="quiet" onPress={retry} /> : undefined
      }
      style={[styles.fill, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.list}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingVertical: spacing.sm },
});
