'use client';

import { createThemeStore, LinkProvider, type SettingsCall, ThemeProvider } from 'oev-design-system/web';
import { type ReactNode, useEffect } from 'react';

import { Link } from './router';
import { supabase } from './supabase';
import { THEME_OPTIONS } from './themeOptions';

const KEY = THEME_OPTIONS.storageKey;

/** This site used to save the colour as `accent`. Kept, or everybody would be back on Ultraviolet. */
function renameAccent(): void {
  try {
    const { accent, ...saved } = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? {};
    if (accent) localStorage.setItem(KEY, JSON.stringify({ accentTheme: accent, ...saved }));
  } catch {
    // Unreadable: the default theme.
  }
}
if (typeof window !== 'undefined') renameAccent();

const call: SettingsCall = async (name, args) => {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
};

/** The theme of the account, the same as on the iPhone and in the other oev apps. This browser keeps a copy for the first paint. */
const theme = createThemeStore({
  ...THEME_OPTIONS,
  call,
  // Only the reason, never what was sent.
  onError: (error) => console.warn('The theme was not synced', error instanceof Error ? error.message : 'unknown'),
});
theme.apply();

/** What every part of the design system needs around it: the theme, and how a link opens a page. */
export function Theme({ children }: { children: ReactNode }) {
  useEffect(() => {
    // Also reports the saved session at the start.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => theme.setUser(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return <ThemeProvider store={theme}><LinkProvider link={Link}>{children}</LinkProvider></ThemeProvider>;
}
