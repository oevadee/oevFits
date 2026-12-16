import { Stack, useRouter } from 'expo-router';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button, CutoutImage, EmptyState, Screen, Text } from '@/components';
import { SCENARIO_LABELS, summaryLine, VERDICTS } from '@/lab/capture/labels';
import { resolveUri, summarize, useLabItems } from '@/lab/storage';
import type { LabItem } from '@/lab/types';
import { radius, spacing, useTheme } from '@/theme';
import { isCutoutSupported } from 'garment-cutout';

const TIPS =
  'Photograph one garment at a time. Lay it flat on a surface in a contrasting colour, in even light without hard shadows.';

export default function LabScreen() {
  const { items, loading, error } = useLabItems();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const columns = width < 380 ? 2 : 3;
  // navigate, unlike push, does not open a second sheet on a double tap.
  const addGarment = () => router.navigate('/lab/capture');

  return (
    <>
      <Stack.Screen options={{ title: 'Cutout lab' }} />
      <Screen padded={false}>
        <FlatList
          key={columns}
          data={items}
          numColumns={columns}
          keyExtractor={(item) => item.id}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <>
              {error ? (
                <Text color="danger" accessibilityRole="alert" style={styles.summary}>
                  Your garments could not be loaded. Close the app and open it again.
                </Text>
              ) : null}
              {isCutoutSupported() ? null : (
                <Text color="danger" style={styles.summary}>
                  Background removal is not available here. It needs a real iPhone and a full build
                  of the app.
                </Text>
              )}
              {items.length > 0 ? (
                <Text color="textMuted" style={styles.summary}>
                  {summaryLine(summarize(items))}
                </Text>
              ) : null}
            </>
          }
          ListEmptyComponent={
            loading || error ? undefined : <EmptyState title="Test your first garment" body={TIPS} />
          }
          renderItem={({ item }) => (
            <GridCell
              item={item}
              width={`${100 / columns}%`}
              onPress={() => router.push({ pathname: '/lab/item/[id]', params: { id: item.id } })}
            />
          )}
        />
        <View style={styles.footer}>
          <Button label="Add garment" onPress={addGarment} />
        </View>
      </Screen>
    </>
  );
}

type GridCellProps = { item: LabItem; width: `${number}%`; onPress: () => void };

function GridCell({ item, width, onPress }: GridCellProps) {
  const { colors } = useTheme();
  const verdict = VERDICTS[item.verdict];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${SCENARIO_LABELS[item.scenario]} garment, ${verdict.label}`}
      accessibilityHint="Opens the details"
      onPress={onPress}
      style={({ pressed }) => [{ width, opacity: pressed ? 0.6 : 1 }]}
    >
      <CutoutImage uri={resolveUri(item.thumbnailPath)} />
      <View style={[styles.mark, { backgroundColor: colors.background, borderColor: colors.line }]}>
        <Text variant="caption" allowFontScaling={false}>
          {verdict.mark}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 1, padding: spacing.sm },
  summary: { padding: spacing.sm },
  footer: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  mark: {
    position: 'absolute',
    right: spacing.sm,
    bottom: spacing.sm,
    width: 22,
    height: 22,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
