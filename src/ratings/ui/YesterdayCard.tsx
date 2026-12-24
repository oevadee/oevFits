import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components';
import { minTouch, radius, spacing, useTheme } from '@/theme';

type Props = { onRate: () => void; onSkip: () => void };

/** One slim banner, so the outfits of today stay the main thing. */
export function YesterdayCard({ onRate, onSkip }: Props) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
        <Image source="sf:sparkles" tintColor={colors.accentText} style={styles.icon} />
      </View>
      <View style={styles.words}>
        <Text style={styles.question}>{'Rate yesterday\u2019s outfit?'}</Text>
        <Text variant="caption" color="textMuted">
          {'Helps tomorrow\u2019s picks'}
        </Text>
      </View>
      <Button
        label="Rate"
        accessibilityLabel={'Rate yesterday\u2019s outfit'}
        onPress={onRate}
        style={styles.rate}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Skip"
        accessibilityHint="Does not ask about yesterday again"
        onPress={onSkip}
        style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
      >
        <Image source="sf:xmark" tintColor={colors.textMuted} style={styles.skipIcon} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingLeft: spacing.sm + 2,
    paddingVertical: spacing.sm,
  },
  badge: { width: 34, height: 34, borderRadius: radius.md - 2, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  icon: { width: 19, height: 19 },
  words: { flex: 1 },
  question: { fontWeight: '700' },
  rate: { borderRadius: radius.full },
  skip: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  skipIcon: { width: 14, height: 14 },
  pressed: { opacity: 0.6 },
});
