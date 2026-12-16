import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components';
import { spacing } from '@/theme';

type Props<T extends string | number> = {
  /** Read before each option, so VoiceOver tells "Warmth, Light" from "Season, Summer". */
  label: string;
  options: readonly T[];
  labels: Record<T, string>;
  selected: readonly T[];
  onPress: (option: T) => void;
  disabled?: boolean;
};

/** Words that wrap instead of shrinking, so they stay readable at any text size. */
export function Choices<T extends string | number>({
  label, options, labels, selected, onPress, disabled,
}: Props<T>) {
  return (
    <View style={styles.row}>
      {options.map((option) => (
        <Chip
          key={option}
          label={labels[option]}
          accessibilityLabel={`${label}, ${labels[option]}`}
          selected={selected.includes(option)}
          onPress={() => onPress(option)}
          disabled={disabled}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
