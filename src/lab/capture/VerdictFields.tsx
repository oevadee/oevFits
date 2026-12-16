import { StyleSheet, TextInput, View } from 'react-native';

import { Chip, Segmented, Text } from '@/components';
import { SCENARIOS, type Verdict } from '@/lab/types';
import { radius, spacing, type, useTheme } from '@/theme';

import { SCENARIO_LABELS, VERDICTS } from './labels';
import type { Draft } from './machine';

const VERDICT_OPTIONS = (Object.keys(VERDICTS) as Verdict[]).map((value) => ({
  value,
  label: VERDICTS[value].label,
}));

type Props = {
  value: Draft;
  onChange: (change: Partial<Draft>) => void;
  onNoteBlur?: () => void;
  disabled?: boolean;
};

export function VerdictFields({ value, onChange, onNoteBlur, disabled = false }: Props) {
  const { colors, scheme } = useTheme();
  return (
    <View style={styles.container}>
      <View style={styles.group}>
        <Text variant="heading">Worth keeping?</Text>
        <Segmented
          label="Verdict"
          options={VERDICT_OPTIONS}
          value={value.verdict}
          onChange={(verdict) => onChange({ verdict })}
          disabled={disabled}
        />
      </View>
      <View style={styles.group}>
        <Text variant="heading">Kind of photo</Text>
        <View style={styles.chips}>
          {SCENARIOS.map((scenario) => (
            <Chip
              key={scenario}
              label={SCENARIO_LABELS[scenario]}
              selected={scenario === value.scenario}
              onPress={() => onChange({ scenario })}
              disabled={disabled}
            />
          ))}
        </View>
      </View>
      <View style={styles.group}>
        <Text variant="heading">Note</Text>
        <TextInput
          accessibilityLabel="Note, optional"
          accessibilityState={{ disabled }}
          value={value.note}
          onChangeText={(note) => onChange({ note })}
          onBlur={onNoteBlur}
          editable={!disabled}
          multiline
          maxLength={500}
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          placeholder="What went wrong, or well? (optional)"
          placeholderTextColor={colors.textMuted}
          keyboardAppearance={scheme}
          selectionColor={colors.accent}
          style={[styles.note, { color: colors.text, backgroundColor: colors.surface }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  group: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  note: {
    fontSize: type.body.fontSize,
    minHeight: 88,
    padding: spacing.md,
    paddingTop: spacing.md,
    borderRadius: radius.md,
    textAlignVertical: 'top',
  },
});
