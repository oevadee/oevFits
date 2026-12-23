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

import { useHeaderOptions } from '@/navigation/headerOptions';
import { useReminders } from '@/reminders/useReminders';
import { startSync } from '@/sync';
import { themeSync, useThemeSync } from '@/sync/theme';
import { ThemeProvider, useTheme } from '@/theme';
import { clearCaptureCache } from '@/wardrobe/photo/cache';
import { sweepOrphans } from '@/wardrobe/storage';

SplashScreen.preventAutoHideAsync().catch(() => {});

clearCaptureCache();

/** Keeps the tabs below whatever a link opens, so there is always a way back. */
export const unstable_settings = { initialRouteName: '(tabs)' };

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider storage={themeSync}>
        <Navigation />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

function Navigation() {
  const { colors, scheme } = useTheme();
  const headerOptions = useHeaderOptions();
  useReminders();
  useThemeSync();

  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        primary: colors.accentText,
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
    startSync();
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
        {/* A sheet over Today: the outfit peeks out above it, and pulling it down closes it. */}
        <Stack.Screen name="rate/[date]" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        {/* Before anyone is signed in. No way back, as there is nothing behind it yet. */}
        <Stack.Screen name="welcome" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
        {/* Once per account, right after the first sign-in. */}
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="day/[date]" options={{ title: '' }} />
        <Stack.Screen name="weather" options={{ title: 'Weather' }} />
        <Stack.Screen name="lock" options={{ title: 'Lock in' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="profile" options={{ title: 'Profile' }} />
        <Stack.Screen name="post/[id]" options={{ title: 'Fit check' }} />
        <Stack.Screen name="activity" options={{ title: 'Activity' }} />
        <Stack.Screen name="steal/[id]" options={{ title: 'Steal the look' }} />
      </Stack>
    </NavigationThemeProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
