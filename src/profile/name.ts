import { readKv, removeKv } from '@/db/kv';

/**
 * The name that older versions kept on this phone. Now it belongs to the account, together with the username
 * (src/social/account/profile.ts). One that never reached the account fills in the form there, once.
 */
const KEY = 'profile.name';
const WHAT = 'the name from an older version';

export const legacyName = (): string | null => readKv(KEY, WHAT)?.trim() || null;

/** Once the account has a name, or after another account came to this phone. */
export const forgetLegacyName = (): void => void removeKv(KEY, WHAT);
