import { StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { radius, spacing, useTheme } from '@/theme';

/** More dots than this say nothing at a glance, so then it is a number. */
const MAX_DOTS = 8;

type Props = { index: number; count: number; onChange: (index: number) => void };

export function PageDots({ index, count, onChange }: Props) {
  const { colors } = useTheme();
  if (count < 2) return null;
  const position = `${index + 1} of ${count}`;
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Outfit"
      accessibilityValue={{ text: position }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => {
        const next = index + (nativeEvent.actionName === 'increment' ? 1 : -1);
        if (next >= 0 && next < count) onChange(next);
      }}
      style={styles.dots}
    >
      {count > MAX_DOTS ? (
        <Text variant="caption" color="textMuted">
          {position}
        </Text>
      ) : (
        Array.from({ length: count }, (_, dot) => (
          <View
            key={dot}
            style={[styles.dot, { backgroundColor: colors.text }, dot !== index && styles.other]}
          />
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.sm, minHeight: spacing.lg },
  dot: { width: 7, height: 7, borderRadius: radius.full },
  other: { opacity: 0.3 },
});
