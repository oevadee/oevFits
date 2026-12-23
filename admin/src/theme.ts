import { createThemeStore, type SettingsCall } from 'oev-design-system/web';

import { paletteFor } from '@/theme/colors';

import { supabase } from './supabase';

const KEY = 'oevfits-web.theme';

/** This site used to save the colour as `accent`. Kept, or everybody would be back on Ultraviolet. */
function renameAccent(): void {
  try {
    const { accent, ...saved } = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? {};
    if (accent) localStorage.setItem(KEY, JSON.stringify({ accentTheme: accent, ...saved }));
  } catch {
    // Unreadable: the default theme.
  }
}
renameAccent();

const call: SettingsCall = async (name, args) => {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
};

/**
 * The theme of the account, the same as on the iPhone and in the other oev apps. This browser keeps a copy, whose
 * background index.html reads before the first paint.
 */
export const theme = createThemeStore({
  storageKey: KEY,
  call,
  // The names that styles.css uses.
  variables: (accentTheme, scheme) => {
    const colors = paletteFor(accentTheme, scheme);
    return {
      '--bg': colors.background, '--surface': colors.surface, '--text': colors.text, '--muted': colors.textMuted,
      '--line': colors.line, '--accent': colors.accent, '--on-accent': colors.onAccent, '--accent-text': colors.accentText,
      '--accent-soft': colors.accentSoft, '--danger': colors.danger, '--tile': colors.garmentTile,
    };
  },
});

supabase.auth.onAuthStateChange((_event, session) => theme.setUser(session?.user.id ?? null));
