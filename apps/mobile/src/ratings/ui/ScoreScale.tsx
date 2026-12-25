import type { Score } from '@oevfits/core/ratings/types';
import { SCORES } from '@oevfits/core/ratings/ui/words';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { minTouch, radius, spacing, useTheme } from '@/theme';


type Props = {
  label: string;
  words: Record<Score, string>;
  value: Score | undefined;
  disabled: boolean;
  onChange: (value: Score) => void;
};

/**
 * Five bars that rise from 1 to 5 and fill up to the score, with words at both ends and for the
 * chosen one. Each step gives a light tick.
 */
export function ScoreScale({ label, words, value, disabled, onChange }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.scale}>
      <View style={styles.row}>
        <Text style={styles.label}>{label}</Text>
        {/* VoiceOver hears it from the step itself. */}
        <Text color="accent" accessibilityElementsHidden style={styles.chosen}>
          {value ? words[value] : ''}
        </Text>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.steps}>
        {SCORES.map((score) => {
          const checked = score === value;
          const filled = value !== undefined && score <= value;
          return (
            <Pressable
              key={score}
              accessibilityRole="radio"
              accessibilityLabel={`${label} ${score} of 5, ${words[score]}`}
              accessibilityState={{ checked, disabled }}
              disabled={disabled}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                onChange(score);
              }}
              style={({ pressed }) => [
                styles.step,
                {
                  height: BAR + score * RISE,
                  backgroundColor: filled ? colors.accent : colors.surface,
                  borderColor: checked ? colors.text : 'transparent',
                },
                pressed && !checked && styles.pressed,
              ]}
            >
              <Text color={filled ? 'onAccent' : 'textMuted'} maxFontSizeMultiplier={2} style={styles.number}>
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

/** The lowest bar is BAR + RISE high, the highest BAR + 5 RISE. Never below a touch target. */
const BAR = 40;
const RISE = 5;

const styles = StyleSheet.create({
  scale: { gap: spacing.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  label: { fontWeight: '600' },
  chosen: { flexShrink: 1, textAlign: 'right' },
  steps: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, minHeight: BAR + 5 * RISE },
  step: {
    flex: 1,
    minHeight: minTouch,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: spacing.sm,
  },
  pressed: { opacity: 0.6 },
  number: { fontWeight: '600' },
  end: { flex: 1 },
  right: { textAlign: 'right' },
});
