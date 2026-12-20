import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { minTouch, radius, spacing, useTheme } from '@/theme';

import { Text } from './Text';

export type ChipProps = {
  label: string;
  selected?: boolean;
  /** A small number in a badge after the label, such as how many garments it holds. */
  count?: number;
  /** Leave out for a plain, non-interactive tag. */
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function Chip({
  label,
  selected = false,
  count,
  onPress,
  disabled = false,
  accessibilityLabel = label,
  style,
}: ChipProps) {
  const { colors } = useTheme();
  const backgroundColor = selected ? colors.accent : colors.surface;
  const text = (
    <View style={styles.row}>
      <Text variant="caption" color={selected ? 'onAccent' : 'text'} style={selected && styles.bold}>
        {label}
      </Text>
      {count === undefined ? null : (
        <Text
          variant="caption"
          color={selected ? 'onAccent' : 'textMuted'}
          style={[styles.count, { backgroundColor: selected ? colors.background + '26' : colors.line }]}
        >
          {count}
        </Text>
      )}
    </View>
  );

  if (!onPress) {
    return (
      <View
        accessible
        accessibilityLabel={accessibilityLabel}
        style={[styles.chip, { backgroundColor }, style]}
      >
        {text}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        styles.pressable,
        { backgroundColor, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
        style,
      ]}
    >
      {text}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  pressable: { minHeight: minTouch },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  bold: { fontWeight: '700' },
  count: {
    minWidth: 24, textAlign: 'center', fontWeight: '700', fontSize: 12,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.full, overflow: 'hidden',
  },
});
