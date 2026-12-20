import { createClient } from '@supabase/supabase-js';

// Both are public: the app ships them too. Access is decided in the database, where every admin
// function checks public.admins first.
const url = import.meta.env.EXPO_PUBLIC_SUPABASE_URL || 'https://tyvnyxzwbdillytwjcqm.supabase.co';
const key = import.meta.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_BPUTvTdsTSNNHlu67OADgQ_5LUPxKYZ';

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'oevfits-admin' },
});
