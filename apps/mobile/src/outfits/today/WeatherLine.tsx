import { degrees, describeFeels, describeRain } from '@oevfits/core/weather/describe';
import type { DayWeather, Place } from '@oevfits/core/weather/types';
import { Image } from 'expo-image';
import { Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components';
import { minTouch, radius, spacing, useTheme } from '@/theme';

type Props = {
  weather: DayWeather | null;
  place: Place | null;
  /** The last attempt to load the forecast failed. */
  failed: boolean;
  onPress: () => void;
};

/** An SF Symbol for the day at a glance. */
export function weatherSymbol(weather: DayWeather | null): string {
  if (!weather) return 'thermometer.medium';
  const { code, wet, rainChance, feelsDay, source } = weather;
  if (code !== null && ((code >= 71 && code <= 77) || code === 85 || code === 86)) return 'cloud.snow';
  if (wet || (source === 'forecast' && rainChance >= 20)) return 'cloud.rain';
  if (feelsDay >= 18) return 'sun.max';
  if (feelsDay <= 0) return 'snowflake';
  return 'cloud.sun';
}

/** The day's weather as one pill: an icon, how warm it feels, and the rest in small words. */
export function WeatherLine({ weather, place, failed, onPress }: Props) {
  const { colors } = useTheme();
  const parts = weather
    ? [
        describeFeels(weather),
        describeRain(weather),
        weather.source === 'manual' ? 'set by you' : place?.name,
        failed && weather.source === 'forecast' ? 'earlier forecast' : null,
      ].filter((part) => part != null)
    : ['Set the weather'];
  const rest = parts.slice(1).join(' \u00B7 ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={parts.join(', ')}
      accessibilityHint="Changes the place or sets the weather by hand"
      onPress={onPress}
      style={({ pressed }) => [styles.pill, { backgroundColor: colors.surface }, pressed && styles.pressed]}
    >
      <Image source={`sf:${weatherSymbol(weather)}`} tintColor={colors.accentText} style={styles.icon} />
      <Text numberOfLines={1} style={styles.words}>
        <Text style={styles.strong}>{weather ? degrees(weather.feelsDay) : parts[0]}</Text>
        {rest ? <Text variant="caption" color="textMuted">{`  ${rest}`}</Text> : null}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.sm + 2,
    paddingRight: spacing.md,
    borderRadius: radius.full,
    alignSelf: 'flex-start',
    flexShrink: 1,
  },
  icon: { width: 22, height: 20 },
  words: { flexShrink: 1 },
  strong: { fontWeight: '700' },
  pressed: { opacity: 0.6 },
});
