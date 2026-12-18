import { readKv, writeKv } from '@/db/kv';

import type { ThemePreference } from './types';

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
