import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { radius, spacing, useTheme } from '@/theme';

import type { Score } from '../types';
import { SCORES } from './words';

type Props = {
  label: string;
  words: Record<Score, string>;
  value: Score | undefined;
  disabled: boolean;
  onChange: (value: Score) => void;
};

/** Five large steps, with words at both ends and for the chosen one. */
export function ScoreScale({ label, words, value, disabled, onChange }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.scale}>
      <View style={styles.row}>
        <Text style={styles.label}>{label}</Text>
        {/* VoiceOver hears it from the step itself. */}
        <Text color="textMuted" accessibilityElementsHidden style={styles.chosen}>
          {value ? words[value] : ''}
        </Text>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.steps}>
        {SCORES.map((score) => {
          const checked = score === value;
          return (
            <Pressable
              key={score}
              accessibilityRole="radio"
              accessibilityLabel={`${label} ${score} of 5, ${words[score]}`}
              accessibilityState={{ checked, disabled }}
              disabled={disabled}
              onPress={() => onChange(score)}
              style={({ pressed }) => [
                styles.step,
                { backgroundColor: checked ? colors.accent : colors.surface },
                pressed && !checked && styles.pressed,
              ]}
            >
              <Text color={checked ? 'onAccent' : 'text'} maxFontSizeMultiplier={2} style={styles.number}>
                {score}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View accessibilityElementsHidden style={styles.row}>
        <Text variant="caption" color="textMuted" style={styles.end}>
          {words[1]}
        </Text>
        <Text variant="caption" color="textMuted" style={[styles.end, styles.right]}>
          {words[5]}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scale: { gap: spacing.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  label: { fontWeight: '600' },
  chosen: { flexShrink: 1, textAlign: 'right' },
  steps: { flexDirection: 'row', gap: spacing.sm },
  step: {
    flex: 1,
    minHeight: 52,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  number: { fontWeight: '600' },
  end: { flex: 1 },
  right: { textAlign: 'right' },
});
