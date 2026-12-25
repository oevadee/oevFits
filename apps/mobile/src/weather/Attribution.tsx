import { Linking, Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components';
import { minTouch } from '@/theme';

/** Open-Meteo's licence (CC BY 4.0) asks for this link wherever its data is used. */
export function Attribution() {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="Weather data by Open-Meteo.com"
      onPress={() => void Linking.openURL('https://open-meteo.com/').catch(() => {})}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Text variant="caption" color="accent">
        Weather data by Open-Meteo.com
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: minTouch, justifyContent: 'center', alignSelf: 'flex-start' },
  pressed: { opacity: 0.6 },
});
