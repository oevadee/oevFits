import { readKv, writeKv } from '@/db/kv';

import { accentThemes, DEFAULT_ACCENT_THEME } from './colors';
import type { AccentTheme, ThemePreference } from './types';

const KEY = 'theme.preference';
const WHAT = 'the theme preference';
const DEFAULT: ThemePreference = 'dark';

/** Synchronous, so the first frame already has the right colours. */
export function readPreference(): ThemePreference {
  const value = readKv(KEY, WHAT);
  return value === 'dark' || value === 'light' || value === 'system' ? value : DEFAULT;
}

export function writePreference(preference: ThemePreference): void {
  writeKv(KEY, preference, WHAT);
}

const ACCENT_KEY = 'theme.accent';
const ACCENT_WHAT = 'the colour theme';

export function readAccentTheme(): AccentTheme {
  const value = readKv(ACCENT_KEY, ACCENT_WHAT);
  return value !== null && Object.hasOwn(accentThemes, value) ? (value as AccentTheme) : DEFAULT_ACCENT_THEME;
}

export function writeAccentTheme(theme: AccentTheme): void {
  writeKv(ACCENT_KEY, theme, ACCENT_WHAT);
}
