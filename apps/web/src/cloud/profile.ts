import { supabase } from '../supabase';

/**
 * The account's settings, in the one `profiles` row that the phone syncs too (src/sync/profile.ts).
 * The phone takes the row whole when it is newer, so a change here keeps every other column as it
 * is and only moves updated_at on. Its display_name is a copy that the database keeps: the name is saved with
 * `saveMe` of ./account, for every oev app.
 */
export type ProfileRow = {
  outfit_count: number | null;
  /** Null until the owner chooses. May hold categories that this build does not know. */
  categories: unknown;
  occasions_enabled: boolean;
};
type Versioned = ProfileRow & { updated_at: number; deleted_at: number | null };

const ID = 'me';
const COLUMNS = 'updated_at, deleted_at, outfit_count, categories, occasions_enabled';
export const NO_PROFILE: ProfileRow = { outfit_count: null, categories: null, occasions_enabled: false };

async function read(): Promise<Versioned | null> {
  const { data, error } = await supabase.from('profiles').select(COLUMNS).eq('id', ID).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Versioned | null;
}

export const fetchProfile = async (): Promise<ProfileRow> => (await read()) ?? NO_PROFILE;

/** What to change, given the row as the cloud has it now. */
export type ProfileChange = (row: ProfileRow) => Partial<ProfileRow>;

const ATTEMPTS = 3;
const UNIQUE_VIOLATION = '23505';

async function write(change: ProfileChange): Promise<ProfileRow> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const row = await read();
    const patch = change(row ?? NO_PROFILE);
    const now = Date.now();
    if (!row) {
      const { error } = await supabase.from('profiles').insert({ id: ID, created_at: now, updated_at: now, ...patch });
      if (!error) return { ...NO_PROFILE, ...patch };
      // Another device made the row just now.
      if (error.code === UNIQUE_VIOLATION) continue;
      throw new Error(error.message);
    }
    const version = Math.max(now, Math.max(row.updated_at, row.deleted_at ?? 0) + 1);
    const { data, error } = await supabase.from('profiles')
      .update({ ...patch, updated_at: version, deleted_at: null }).eq('id', ID).select('id');
    if (error) throw new Error(error.message);
    // The cloud skips a change that is not newer than the row: it moved on since it was read.
    if (data.length > 0) return { ...row, ...patch };
  }
  throw new Error('The profile kept changing');
}

let last: Promise<unknown> = Promise.resolve();

/** One after another, so that two quick taps both count. */
export function changeProfile(change: ProfileChange): Promise<ProfileRow> {
  const next = last.then(() => write(change));
  last = next.catch(() => undefined);
  return next;
}
