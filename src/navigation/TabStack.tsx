import { Stack, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useSyncStatus } from '@/sync';
import { needsOwner } from '@/sync/ui/words';
import { minTouch, radius, useTheme } from '@/theme';

import { useHeaderOptions } from './headerOptions';

/** Native tabs have no header of their own, so each tab is a small stack with one screen. */
export function TabStack({ title, extra }: { title: string; extra?: () => ReactNode }) {
  return (
    <Stack screenOptions={useHeaderOptions()}>
      <Stack.Screen
        name="index"
        options={{
          title,
          headerRight: () =>
            extra ? (
              <View style={styles.buttons}>
                {extra()}
                <SettingsButton />
              </View>
            ) : (
              <SettingsButton />
            ),
        }}
      />
    </Stack>
  );
}

function SettingsButton() {
  const { colors } = useTheme();
  const router = useRouter();
  const attention = needsOwner(useSyncStatus(), Date.now());
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={attention ? 'Settings, cloud sync needs you' : 'Settings'}
      accessibilityState={{ disabled: false }}
      onPress={() => router.push('/settings')}
      style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
    >
      <Image source="sf:gearshape" tintColor={colors.accentText} style={styles.icon} />
      {attention ? <View style={[styles.dot, { backgroundColor: colors.danger }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', alignItems: 'center' },
  headerButton: {
    width: minTouch,
    height: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  dot: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: radius.full },
  icon: { width: 24, height: 24 },
});
