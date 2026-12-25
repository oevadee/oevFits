import type { ThemeStorage } from 'oev-design-system/native';

import { readKv, writeKv } from '@/db/kv';

const PREFERENCE = { key: 'theme.preference', what: 'the theme preference' };
const ACCENT = { key: 'theme.accent', what: 'the colour theme' };

/** Keeps the theme on this phone. The design system replaces a missing or unknown value by its default. */
export const themeStorage: ThemeStorage = {
  read: () => ({
    preference: readKv(PREFERENCE.key, PREFERENCE.what),
    accentTheme: readKv(ACCENT.key, ACCENT.what),
  }),
  write: ({ preference, accentTheme }) => {
    if (preference) writeKv(PREFERENCE.key, preference, PREFERENCE.what);
    if (accentTheme) writeKv(ACCENT.key, accentTheme, ACCENT.what);
  },
};
