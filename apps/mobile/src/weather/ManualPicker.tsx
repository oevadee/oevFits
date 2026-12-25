import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components';
import { spacing } from '@/theme';

import { MANUAL_WEATHER } from './manual';
import { setManualWeather } from './store';
import type { DayWeather } from './types';

type Props = {
  /** The weather now in use. */
  weather: DayWeather | null;
  onPick?: () => void;
};

/** The answers to "How does it feel outside?" */
export function ManualPicker({ weather, onPick }: Props) {
  const manual = weather?.source === 'manual' ? weather : null;
  return (
    <View style={styles.options}>
      {MANUAL_WEATHER.map(({ value, label, feels }) => (
        <Chip
          key={value}
          label={label}
          accessibilityLabel={`${label}, about ${feels} degrees`}
          selected={manual?.feelsDay === feels}
          onPress={() => {
            setManualWeather(value, manual?.wet ?? false);
            onPick?.();
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
