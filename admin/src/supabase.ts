import { createClient } from '@supabase/supabase-js';

// Both are public: the app ships them too. Access is decided in the database: row level security keeps
// everyone to their own rows, and every admin function checks public.admins first.
export const SUPABASE_URL = import.meta.env.EXPO_PUBLIC_SUPABASE_URL || 'https://tyvnyxzwbdillytwjcqm.supabase.co';
const key = import.meta.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_BPUTvTdsTSNNHlu67OADgQ_5LUPxKYZ';

/**
 * What a link from an email brought along. Read before the client below, which signs in with the
 * address and then clears it.
 */
const link = new URLSearchParams(window.location.hash.slice(1));
/** The link of a forgotten password: a new one is chosen before anything else opens. */
export const openedResetLink = link.get('type') === 'recovery' && link.has('access_token');
/** A link that was used already or is too old. */
export const openedDeadLink = link.has('error_code') || link.has('error');

export const supabase = createClient(SUPABASE_URL, key, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'oevfits-web' },
});
