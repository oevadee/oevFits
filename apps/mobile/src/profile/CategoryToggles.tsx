import { CATEGORY_GROUPS, ownedNote } from '@oevfits/core/profile/categoryRules';
import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { CATEGORIES, type Category } from '@oevfits/core/wardrobe/types';
import { StyleSheet, View } from 'react-native';

import { Switch, Text } from '@/components';
import { spacing } from '@/theme';


/** One switch per category. Switching one off never touches the clothes in it. */
export function CategoryToggles({ enabled, owned, onToggle }: {
  enabled: readonly Category[];
  owned: ReadonlyMap<Category, number>;
  onToggle: (category: Category, on: boolean) => void;
}) {
  return (
    <View style={styles.groups}>
      {CATEGORY_GROUPS.map(({ title, slots }) => (
        <View key={title} style={styles.group}>
          <Text variant="caption" color="textMuted" accessibilityRole="header">{title}</Text>
          {CATEGORIES.filter((category) => slots.includes(CATEGORY_INFO[category].slot)).map((category) => {
            const { label } = CATEGORY_INFO[category];
            const on = enabled.includes(category);
            return (
              <Switch
                key={category}
                label={label}
                note={ownedNote(owned.get(category) ?? 0, on)}
                value={on}
                onChange={(next) => onToggle(category, next)}
              />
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
});
