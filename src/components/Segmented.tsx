import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { minTouch, radius, spacing, useTheme } from '@/theme';

import { Text } from './Text';

export type SegmentedProps<T extends string> = {
  /** Read by VoiceOver for the whole group. */
  label: string;
  options: readonly { value: T; label: string }[];
  /** `null` when nothing is chosen yet. */
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  style,
}: SegmentedProps<T>) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.track, { backgroundColor: colors.surface, opacity: disabled ? 0.4 : 1 }, style]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            onPress={() => {
              if (!selected) onChange(option.value);
            }}
            style={({ pressed }) => [
              styles.segment,
              selected && { backgroundColor: colors.accent },
              pressed && !selected && styles.pressed,
            ]}
          >
            <Text
              variant="caption"
              color={selected ? 'onAccent' : 'text'}
              style={[styles.label, selected && styles.selectedLabel]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', padding: spacing.xs, borderRadius: radius.md },
  segment: {
    flex: 1,
    minHeight: minTouch,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  label: { textAlign: 'center' },
  selectedLabel: { fontWeight: '600' },
});
