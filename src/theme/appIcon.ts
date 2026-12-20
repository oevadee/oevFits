import { getAppIconName, setAlternateAppIcon, supportsAlternateIcons } from 'expo-alternate-app-icons';

import { DEFAULT_ACCENT_THEME } from './colors';
import type { AccentTheme } from './types';

/**
 * The home screen icon for a colour theme. The default theme uses the primary icon (null); every
 * other theme has an alternate icon named in app.json under `expo-alternate-app-icons`, each with
 * light, dark and tinted variants that iOS picks from the home screen's appearance.
 */
export function appIconFor(theme: AccentTheme): string | null {
  return theme === DEFAULT_ACCENT_THEME ? null : theme.charAt(0).toUpperCase() + theme.slice(1);
}

/** Switches the icon when it differs. iOS shows its own "You have changed the icon" alert. */
export async function syncAppIcon(theme: AccentTheme): Promise<void> {
  if (!supportsAlternateIcons) return;
  const wanted = appIconFor(theme);
  if (getAppIconName() === wanted) return;
  try {
    await setAlternateAppIcon(wanted);
  } catch (error) {
    console.warn('Could not change the app icon', error);
  }
}
