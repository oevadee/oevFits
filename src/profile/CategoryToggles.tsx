import { StyleSheet, Switch, View } from 'react-native';

import { Text } from '@/components';
import { minTouch, spacing, useTheme } from '@/theme';
import { CATEGORY_INFO } from '@/wardrobe/categories';
import { CATEGORIES, type Category, type Slot } from '@/wardrobe/types';

/** Grouped by what they are for, in the order of getting dressed. */
const GROUPS: { title: string; slots: readonly Slot[] }[] = [
  { title: 'Tops', slots: ['base'] },
  { title: 'Dresses', slots: ['dress'] },
  { title: 'Layers', slots: ['mid', 'outer'] },
  { title: 'Bottoms', slots: ['bottom'] },
  { title: 'Socks and tights', slots: ['socks'] },
  { title: 'Shoes', slots: ['shoes'] },
  { title: 'Headwear', slots: ['head'] },
  { title: 'Bags', slots: ['bag'] },
];

const owning = (count: number) => (count === 1 ? '1 garment' : `${count} garments`);

/** One switch per category. Switching one off never touches the clothes in it. */
export function CategoryToggles({ enabled, owned, onToggle }: {
  enabled: readonly Category[];
  owned: ReadonlyMap<Category, number>;
  onToggle: (category: Category, on: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.groups}>
      {GROUPS.map(({ title, slots }) => (
        <View key={title} style={styles.group}>
          <Text variant="caption" color="textMuted" accessibilityRole="header">{title}</Text>
          {CATEGORIES.filter((category) => slots.includes(CATEGORY_INFO[category].slot)).map((category) => {
            const { label } = CATEGORY_INFO[category];
            const on = enabled.includes(category);
            const count = owned.get(category) ?? 0;
            const note = count === 0 ? null : on ? owning(count) : `${owning(count)}, still in your wardrobe`;
            return (
              <View key={category} style={styles.row}>
                <View style={styles.words}>
                  <Text>{label}</Text>
                  {note ? <Text variant="caption" color="textMuted">{note}</Text> : null}
                </View>
                <Switch
                  accessibilityLabel={label}
                  accessibilityHint={note ?? undefined}
                  value={on}
                  onValueChange={(next) => onToggle(category, next)}
                  trackColor={{ true: colors.accent, false: colors.line }}
                  ios_backgroundColor={colors.line}
                />
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  groups: { gap: spacing.lg },
  group: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouch },
  words: { flex: 1 },
});
