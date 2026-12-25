import { MANUAL_WEATHER } from '@oevfits/core/weather/manual';
import type { DayWeather } from '@oevfits/core/weather/types';
import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components';
import { spacing } from '@/theme';

import { setManualWeather } from './store';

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
