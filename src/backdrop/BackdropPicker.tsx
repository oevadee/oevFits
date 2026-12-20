import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { radius, spacing, useTheme } from '@/theme';

import { BACKDROPS, setBackdrop, useBackdrop } from './backdrop';
import { BackdropView } from './BackdropView';

const WIDTH = 72;

/** Shows every background as it is. Goes into the settings screen, from edge to edge. */
export function BackdropPicker() {
  const { colors } = useTheme();
  const selected = useBackdrop().id;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel="Background behind your clothes"
      style={styles.row}
      contentContainerStyle={styles.content}
    >
      {BACKDROPS.map((backdrop) => {
        const checked = backdrop.id === selected;
        return (
          <Pressable
            key={backdrop.id}
            accessibilityRole="radio"
            accessibilityLabel={backdrop.label}
            accessibilityState={{ checked }}
            onPress={() => setBackdrop(backdrop.id)}
            style={({ pressed }) => [styles.option, pressed && styles.pressed]}
          >
            <View style={[styles.ring, { borderColor: checked ? colors.accentText : 'transparent' }]}>
              <View style={styles.sample}>
                <BackdropView backdrop={backdrop} />
              </View>
            </View>
            <Text variant="caption" color={checked ? 'text' : 'textMuted'} numberOfLines={1}>
              {backdrop.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // A scroll view would otherwise take all the height that is left.
  row: { flexGrow: 0, marginHorizontal: -spacing.md },
  content: { paddingHorizontal: spacing.md - 4, gap: spacing.xs },
  option: { alignItems: 'center', gap: spacing.xs, maxWidth: WIDTH + 24 },
  pressed: { opacity: 0.7 },
  ring: { borderWidth: 2, borderRadius: radius.md + 4, padding: 2 },
  sample: { width: WIDTH, height: 96 },
});
