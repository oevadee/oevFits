import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { minTouch, useTheme } from '@/theme';

type Props = { onPress: () => void; busy?: boolean; disabled?: boolean };

/** The iOS share icon. Makes a picture of the outfit for Instagram Stories and the share sheet. */
export function ShareButton({ onPress, busy = false, disabled = false }: Props) {
  const { colors } = useTheme();
  const inactive = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Share as picture"
      accessibilityHint="Makes a picture of this outfit for Instagram Stories or Messages"
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [styles.button, (pressed || disabled) && styles.faded]}
    >
      {busy ? (
        <ActivityIndicator color={colors.accentText} />
      ) : (
        <Image source="sf:square.and.arrow.up" tintColor={colors.accentText} style={styles.icon} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  faded: { opacity: 0.5 },
  icon: { width: 22, height: 24 },
});
