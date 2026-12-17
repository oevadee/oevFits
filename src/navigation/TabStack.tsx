import { Stack, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, StyleSheet } from 'react-native';

import { minTouch, useTheme } from '@/theme';

import { useHeaderOptions } from './headerOptions';

/** Native tabs have no header of their own, so each tab is a small stack with one screen. */
export function TabStack({ title }: { title: string }) {
  return (
    <Stack screenOptions={useHeaderOptions()}>
      <Stack.Screen name="index" options={{ title, headerRight: () => <SettingsButton /> }} />
    </Stack>
  );
}

function SettingsButton() {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Settings"
      accessibilityState={{ disabled: false }}
      onPress={() => router.push('/settings')}
      style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
    >
      <Image source="sf:gearshape" tintColor={colors.accent} style={styles.icon} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headerButton: {
    width: minTouch,
    height: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  icon: { width: 24, height: 24 },
});
