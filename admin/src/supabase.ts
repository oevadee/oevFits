import { createClient } from '@supabase/supabase-js';

// Both are public: the app ships them too. Access is decided in the database: row level security keeps
// everyone to their own rows, and every admin function checks public.admins first.
export const SUPABASE_URL = import.meta.env.EXPO_PUBLIC_SUPABASE_URL || 'https://tyvnyxzwbdillytwjcqm.supabase.co';
const key = import.meta.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_BPUTvTdsTSNNHlu67OADgQ_5LUPxKYZ';

export const supabase = createClient(SUPABASE_URL, key, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'oevfits-web' },
});
