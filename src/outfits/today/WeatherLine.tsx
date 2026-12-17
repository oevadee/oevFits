import { Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components';
import { minTouch } from '@/theme';
import { describeFeels, describeRain } from '@/weather';
import type { DayWeather, Place } from '@/weather/types';

type Props = {
  weather: DayWeather | null;
  place: Place | null;
  /** The last attempt to load the forecast failed. */
  failed: boolean;
  onPress: () => void;
};

export function WeatherLine({ weather, place, failed, onPress }: Props) {
  const parts = weather
    ? [
        describeFeels(weather),
        describeRain(weather),
        weather.source === 'manual' ? 'set by you' : place?.name,
        failed && weather.source === 'forecast' ? 'earlier forecast' : null,
      ].filter((part) => part != null)
    : ['Set the weather'];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={parts.join(', ')}
      accessibilityHint="Changes the place or sets the weather by hand"
      onPress={onPress}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}
    >
      <Text color="textMuted">{parts.join(' \u00B7 ')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { minHeight: minTouch, justifyContent: 'center', alignSelf: 'flex-start' },
  pressed: { opacity: 0.6 },
});
