import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button, EmptyState, Screen, Text } from '@/components';
import { useOccasionsEnabled } from '@/profile/occasions';
import { syncNow, useSyncStatus } from '@/sync';
import { needsSignIn, PROBLEMS } from '@/sync/ui/words';
import { spacing, useTheme } from '@/theme';

import { FRAME_RATIO } from '../framing';
import { useCategoryCounts, useGarments } from '../storage';
import { STATUSES, type Garment } from '../types';
import { activeFilters, NO_FILTER, toParams, toQuery, type WardrobeFilter } from './filter';
import { FilterBar } from './FilterBar';
import { GarmentCell } from './GarmentCell';
import { rememberList } from './lastList';

const GAP = spacing.sm;

export function WardrobeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const [chosen, setChosen] = useState<WardrobeFilter>(NO_FILTER);

  const list = useRef<FlatList<Garment>>(null);
  const changeFilter = (next: WardrobeFilter) => {
    setChosen(next);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const everything = useGarments({ statuses: [...STATUSES] });
  const occasionsOn = useOccasionsEnabled();
  // When the last garment of a category goes, its chip goes too, so fall back to all.
  const shown =
    chosen.category === null ||
    everything.loading ||
    everything.garments.some((garment) => garment.category === chosen.category)
      ? chosen
      : { ...chosen, category: null };
  // With occasions off there is no way to see or clear that filter.
  const filter = occasionsOn ? shown : { ...shown, occasion: null };
  const { garments, loading, error } = useGarments(toQuery(filter));
  const counts = useCategoryCounts({
    seasons: filter.seasons, statuses: filter.statuses, occasion: filter.occasion ?? undefined,
  });

  // Larger text needs wider cells for the laundry tag.
  const columns = width < 360 || fontScale > 1.3 ? 2 : 3;
  const cellWidth = Math.floor((width - GAP * (columns + 1)) / columns);
  const rowHeight = cellWidth / FRAME_RATIO + GAP;

  const open = useCallback(
    (garment: Garment) => {
      if (!loading) rememberList(filter, garments);
      router.navigate({ pathname: '/garment/[id]', params: { id: garment.id, ...toParams(filter) } });
    },
    [filter, garments, loading, router],
  );
  const add = () =>
    router.navigate({ pathname: '/add', params: filter.category ? { category: filter.category } : {} });

  const sync = useSyncStatus();
  const noClothes =
    !loading && !everything.loading && !error && !everything.error && everything.garments.length === 0;

  const empty = () => {
    if (loading || everything.loading) {
      return <ActivityIndicator color={colors.textMuted} accessibilityLabel="Loading your wardrobe" style={styles.spinner} />;
    }
    if (error || everything.error) return undefined;
    if (everything.garments.length === 0) {
      return <NoClothes />;
    }
    if (filter.category === null && activeFilters(filter) === 0) {
      return (
        <EmptyState
          title="Everything is archived"
          action={{ label: 'Show archived', onPress: () => setChosen({ ...NO_FILTER, statuses: ['archived'] }) }}
        />
      );
    }
    return (
      <EmptyState
        title="No matches"
        body="No clothes fit this filter."
        action={{ label: 'Clear filter', onPress: () => setChosen(NO_FILTER) }}
      />
    );
  };

  return (
    <Screen padded={false}>
      {everything.garments.length > 0 ? (
        <FilterBar filter={filter} counts={counts} onChange={changeFilter} />
      ) : null}
      {error || everything.error ? (
        <Text color="danger" accessibilityRole="alert" style={styles.error}>
          Your wardrobe could not be loaded. Close the app and open it again.
        </Text>
      ) : null}
      <FlatList
        ref={list}
        key={columns}
        data={garments}
        numColumns={columns}
        keyExtractor={(garment) => garment.id}
        renderItem={({ item }) => <GarmentCell garment={item} width={cellWidth} onPress={open} />}
        // With more than one column, `index` counts rows.
        getItemLayout={(_, index) => ({ length: rowHeight, offset: GAP + rowHeight * index, index })}
        initialNumToRender={6}
        windowSize={7}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        ListEmptyComponent={empty()}
      />
      <View style={styles.footer}>
        <Button label="Add garment" onPress={add} />
        {noClothes && sync.configured && needsSignIn(sync) ? (
          <Button
            label="Already have a wardrobe? Sign in"
            variant="quiet"
            onPress={() => router.navigate('/sign-in')}
          />
        ) : null}
      </View>
    </Screen>
  );
}

function NoClothes() {
  const { colors } = useTheme();
  const sync = useSyncStatus();
  // A new phone that has not heard from the cloud yet. Its wardrobe only looks empty.
  if (sync.configured && !needsSignIn(sync) && sync.lastSyncedAt === null) {
    if (sync.problem && !sync.running) {
      return (
        <EmptyState
          title="Your wardrobe is not here yet"
          body={sync.problem === 'offline' ? 'No connection. It arrives once you are online.' : PROBLEMS[sync.problem]}
          action={{ label: 'Sync now', onPress: () => void syncNow() }}
        />
      );
    }
    return (
      <View accessible accessibilityLabel="Getting your wardrobe" accessibilityState={{ busy: true }} style={styles.getting}>
        <ActivityIndicator color={colors.textMuted} />
        <Text color="textMuted">Getting your wardrobe…</Text>
      </View>
    );
  }
  return (
    <EmptyState
      title="No clothes yet"
      body="Photograph your first garment. The background is removed for you."
    />
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 1, paddingTop: GAP },
  row: { gap: GAP, paddingHorizontal: GAP, marginBottom: GAP },
  spinner: { flex: 1 },
  getting: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  error: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  footer: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.xs },
});
