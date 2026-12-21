import { useSyncExternalStore } from 'react';

import { accentThemes, DEFAULT_ACCENT_THEME, paletteFor, type ColorScheme } from '@/theme/colors';
import type { AccentTheme, ThemePreference } from '@/theme/types';

/**
 * The app's colour themes on the web, as CSS variables on the root element. Like on the phone the
 * choice belongs to the device, so it stays in this browser and changes nothing on the iPhone.
 */
export type ThemeChoice = { preference: ThemePreference; accent: AccentTheme };

const KEY = 'oevfits-web.theme';
/** Read by index.html before the first paint, so that a light theme does not flash dark. */
const BACKGROUND_KEY = 'oevfits-web.theme-background';
const system = window.matchMedia('(prefers-color-scheme: light)');

function read(): ThemeChoice {
  let saved: Partial<ThemeChoice> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<ThemeChoice> | null;
  } catch {
    // Unreadable: the default theme.
  }
  const { preference, accent } = saved ?? {};
  return {
    preference: preference === 'light' || preference === 'system' ? preference : 'dark',
    accent: accent && Object.hasOwn(accentThemes, accent) ? accent : DEFAULT_ACCENT_THEME,
  };
}

let choice = read();
const listeners = new Set<() => void>();

const schemeOf = ({ preference }: ThemeChoice): ColorScheme =>
  preference === 'system' ? (system.matches ? 'light' : 'dark') : preference;

/** Paints the page. Call once before the first render. */
export function applyTheme(): void {
  const scheme = schemeOf(choice);
  const colors = paletteFor(choice.accent, scheme);
  const root = document.documentElement;
  root.dataset.scheme = scheme;
  root.style.colorScheme = scheme;
  const variables = {
    '--bg': colors.background, '--surface': colors.surface, '--text': colors.text, '--muted': colors.textMuted,
    '--line': colors.line, '--accent': colors.accent, '--on-accent': colors.onAccent, '--accent-text': colors.accentText,
    '--accent-soft': colors.accentSoft, '--danger': colors.danger, '--tile': colors.garmentTile,
  };
  for (const [name, value] of Object.entries(variables)) root.style.setProperty(name, value);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.background);
  try {
    localStorage.setItem(BACKGROUND_KEY, colors.background);
  } catch {
    // Private mode or full: only the first paint may be dark.
  }
}

function refresh(): void {
  applyTheme();
  listeners.forEach((listener) => listener());
}

system.addEventListener('change', refresh);
// Changed in another tab.
window.addEventListener('storage', (event) => {
  if (event.key !== KEY) return;
  choice = read();
  refresh();
});

export function setTheme(change: Partial<ThemeChoice>): void {
  choice = { ...choice, ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(choice));
  } catch {
    // Lasts until the page is closed.
  }
  refresh();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useTheme(): ThemeChoice & { scheme: ColorScheme } {
  const current = useSyncExternalStore(subscribe, () => choice);
  const scheme = useSyncExternalStore(subscribe, () => schemeOf(choice));
  return { ...current, scheme };
}
