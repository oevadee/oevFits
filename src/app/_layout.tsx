import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as NavigationThemeProvider,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { clearCaptureCache, recordLaunch } from '@/lab/storage';
import { useHeaderOptions } from '@/navigation/headerOptions';
import { ThemeProvider, useTheme } from '@/theme';
import { sweepOrphans } from '@/wardrobe/storage';

SplashScreen.preventAutoHideAsync().catch(() => {});

clearCaptureCache();
recordLaunch().catch((error: unknown) => {
  console.error('Could not record this launch', error);
});

/** Keeps the tabs below whatever a link opens, so there is always a way back. */
export const unstable_settings = { initialRouteName: '(tabs)' };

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
  const headerOptions = useHeaderOptions();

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
      <Stack screenOptions={headerOptions}>
        {/* The title is what VoiceOver says for the back button. */}
        <Stack.Screen name="(tabs)" options={{ title: 'Back', headerShown: false }} />
        <Stack.Screen name="garment/[id]" options={{ title: '' }} />
        {/* These draw their own header. Never toggle headerShown on a modal: it remounts the screen. */}
        <Stack.Screen name="add" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="edit/[id]" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="weather" options={{ title: 'Weather' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="lab/index" options={{ title: 'Cutout lab' }} />
        <Stack.Screen name="lab/capture" options={{ title: 'New garment', presentation: 'modal' }} />
        <Stack.Screen name="lab/item/[id]" options={{ title: 'Garment' }} />
      </Stack>
    </NavigationThemeProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
