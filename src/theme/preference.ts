import Storage from 'expo-sqlite/kv-store';

import type { ThemePreference } from './types';

const KEY = 'theme.preference';
const DEFAULT: ThemePreference = 'dark';

/** Synchronous, so the first frame already has the right colours. */
export function readPreference(): ThemePreference {
  try {
    const value = Storage.getItemSync(KEY);
    return value === 'dark' || value === 'light' || value === 'system' ? value : DEFAULT;
  } catch (error) {
    console.warn('Could not read the theme preference', error);
    return DEFAULT;
  }
}

export function writePreference(preference: ThemePreference): void {
  try {
    Storage.setItemSync(KEY, preference);
  } catch (error) {
    console.warn('Could not save the theme preference', error);
  }
}
