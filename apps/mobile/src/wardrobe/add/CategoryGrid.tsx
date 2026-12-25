import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { FRAME_RATIO } from '@oevfits/core/wardrobe/framing';
import type { Category } from '@oevfits/core/wardrobe/types';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { GuideOutline } from '@/camera';
import { Screen, Text } from '@/components';
import { radius, spacing, useTheme } from '@/theme';


const COLUMNS = 3;

/** One tile per category that is switched on. */
export function CategoryGrid({ categories, onChoose }: {
  categories: readonly Category[];
  onChoose: (category: Category) => void;
}) {
  const { colors } = useTheme();
  const window = useWindowDimensions();
  const tile = Math.floor((window.width - 2 * spacing.md - (COLUMNS - 1) * spacing.sm) / COLUMNS);
  const drawing = tile - 2 * spacing.sm;

  return (
    <Screen scroll style={styles.grid}>
      {categories.map((category) => (
        <Pressable
          key={category}
          accessibilityRole="button"
          accessibilityLabel={CATEGORY_INFO[category].label}
          onPress={() => onChoose(category)}
          style={({ pressed }) => [
            styles.tile,
            { width: tile, backgroundColor: colors.surface, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <View style={styles.drawing}>
            <GuideOutline
              category={category} width={drawing} height={drawing / FRAME_RATIO} color={colors.textMuted}
            />
          </View>
          <Text variant="caption">{CATEGORY_INFO[category].label}</Text>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start', gap: spacing.sm },
  tile: { alignItems: 'center', padding: spacing.sm, borderRadius: radius.lg, borderCurve: 'continuous' },
  drawing: { pointerEvents: 'none' },
});
