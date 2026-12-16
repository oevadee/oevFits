import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button, EmptyState, Screen, Text } from '@/components';
import { useLabItems } from '@/lab/storage';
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
  // When the last garment of a category goes, its chip goes too, so fall back to all.
  const filter =
    chosen.category === null ||
    everything.loading ||
    everything.garments.some((garment) => garment.category === chosen.category)
      ? chosen
      : { ...chosen, category: null };
  const { garments, loading, error } = useGarments(toQuery(filter));
  const counts = useCategoryCounts({ seasons: filter.seasons, statuses: filter.statuses });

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
      </View>
    </Screen>
  );
}

function NoClothes() {
  const lab = useLabItems();
  return (
    <View style={styles.noClothes}>
      <EmptyState
        title="No clothes yet"
        body="Photograph your first garment. The background is removed for you."
      />
      {lab.items.length > 0 ? (
        <Text variant="caption" color="textMuted" style={styles.labNote}>
          Your test photos are still in Settings &gt; Cutout lab.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 1, paddingTop: GAP },
  row: { gap: GAP, paddingHorizontal: GAP, marginBottom: GAP },
  noClothes: { flex: 1 },
  labNote: { textAlign: 'center', padding: spacing.md },
  spinner: { flex: 1 },
  error: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  footer: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
});
