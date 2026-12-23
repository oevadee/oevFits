import { createThemeSync } from 'oev-design-system/native';
import { useEffect } from 'react';

import { readKv, writeKv } from '@/db/kv';
import { themeStorage } from '@/theme/preference';

import { callCloud, useSyncStatus } from '.';

const PENDING = { key: 'theme.pending', what: 'the theme for the account' };

/** The theme of the account, the same in every oev app. This phone keeps its own copy, so it works offline too. */
export const themeSync = createThemeSync({
  local: themeStorage,
  pending: {
    read: () => readKv(PENDING.key, PENDING.what),
    write: (text) => void writeKv(PENDING.key, text, PENDING.what),
  },
  call: (name, args) => callCloud(name, args),
});

/** Follows who is signed in. Goes once in the root layout. */
export function useThemeSync(): void {
  // The email stands for the account: all that counts is whether it is another one.
  const { email } = useSyncStatus();
  useEffect(() => themeSync.setUser(email), [email]);
}
