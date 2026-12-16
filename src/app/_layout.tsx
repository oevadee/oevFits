import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as NavigationThemeProvider,
  useRouter,
} from 'expo-router';
import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { clearCaptureCache, recordLaunch } from '@/lab/storage';
import { minTouch, ThemeProvider, useTheme } from '@/theme';
import { sweepOrphans } from '@/wardrobe/storage';

SplashScreen.preventAutoHideAsync().catch(() => {});

clearCaptureCache();
recordLaunch().catch((error: unknown) => {
  console.error('Could not record this launch', error);
});

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider>
        <Navigation />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

function Navigation() {
  const { colors, scheme } = useTheme();

  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        primary: colors.accent,
        background: colors.background,
        card: colors.background,
        text: colors.text,
        border: colors.line,
        notification: colors.danger,
      },
    };
  }, [colors, scheme]);

  useEffect(() => {
    SplashScreen.hide();
    // After the first screen, so cleaning up never delays the start. It handles its own errors.
    const cleanUp = setTimeout(() => void sweepOrphans(), 1000);
    return () => clearTimeout(cleanUp);
  }, []);

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          // An explicit background also keeps content below the header on iOS 26+.
          headerStyle: { backgroundColor: colors.background },
          headerTransparent: false,
          headerShadowVisible: false,
          headerTintColor: colors.accent,
          headerTitleStyle: { color: colors.text },
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen
          name="index"
          options={{ title: 'Wardrobe', headerRight: () => <SettingsButton /> }}
        />
        <Stack.Screen name="garment/[id]" options={{ title: '' }} />
        {/* These draw their own header. Never toggle headerShown on a modal: it remounts the screen. */}
        <Stack.Screen name="add" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="edit/[id]" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="lab/index" options={{ title: 'Cutout lab' }} />
        <Stack.Screen name="lab/capture" options={{ title: 'New garment', presentation: 'modal' }} />
        <Stack.Screen name="lab/item/[id]" options={{ title: 'Garment' }} />
      </Stack>
    </NavigationThemeProvider>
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
  root: { flex: 1 },
  headerButton: {
    width: minTouch,
    height: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  icon: { width: 24, height: 24 },
});
