import { StyleSheet, Switch, View } from 'react-native';

import { Text } from '@/components';
import { minTouch, spacing, useTheme } from '@/theme';
import { CATEGORY_INFO } from '@/wardrobe/categories';
import { CATEGORIES, type Category } from '@/wardrobe/types';

import { CATEGORY_GROUPS, ownedNote } from './categoryRules';

/** One switch per category. Switching one off never touches the clothes in it. */
export function CategoryToggles({ enabled, owned, onToggle }: {
  enabled: readonly Category[];
  owned: ReadonlyMap<Category, number>;
  onToggle: (category: Category, on: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.groups}>
      {CATEGORY_GROUPS.map(({ title, slots }) => (
        <View key={title} style={styles.group}>
          <Text variant="caption" color="textMuted" accessibilityRole="header">{title}</Text>
          {CATEGORIES.filter((category) => slots.includes(CATEGORY_INFO[category].slot)).map((category) => {
            const { label } = CATEGORY_INFO[category];
            const on = enabled.includes(category);
            const note = ownedNote(owned.get(category) ?? 0, on);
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
