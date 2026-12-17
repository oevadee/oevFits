import { StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components';
import { radius, spacing, useTheme } from '@/theme';

type Props = { onRate: () => void; onSkip: () => void };

/** One calm row, so the outfits of today stay the main thing. */
export function YesterdayCard({ onRate, onSkip }: Props) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <Text style={styles.question}>{'Rate yesterday\u2019s outfit?'}</Text>
      <View style={styles.buttons}>
        <Button label="Skip" variant="quiet" accessibilityHint="Does not ask about yesterday again" onPress={onSkip} style={styles.button} />
        <Button
          label="Rate"
          variant="secondary"
          accessibilityLabel={'Rate yesterday\u2019s outfit'}
          onPress={onRate}
          style={[styles.button, { backgroundColor: colors.line }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    // With large text the buttons go below the question.
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.sm,
    borderRadius: radius.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    paddingVertical: spacing.xs,
  },
  question: { flexGrow: 1, flexShrink: 1 },
  // Narrow, so that the question stays on one line on a small phone.
  button: { paddingHorizontal: spacing.sm },
  buttons: { flexDirection: 'row', gap: spacing.xs },
});
