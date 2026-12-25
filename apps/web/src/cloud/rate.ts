import type { RatingInput } from '@oevfits/core/ratings/types';

import { supabase } from '../supabase';
import { createId } from './wear';

/**
 * Rating a worn day, written to the cloud as the phone writes it (src/ratings/storage/store.ts): one
 * live rating per wear, changed in place, and a change always newer than the row.
 */
type Versioned = { id: string; updated_at: number; deleted_at: number | null };
const nextVersion = (row: Versioned, now: number) => Math.max(now, Math.max(row.updated_at, row.deleted_at ?? 0) + 1);

async function liveRatings(wearId: string): Promise<Versioned[]> {
  const { data, error } = await supabase.from('ratings').select('id, updated_at, deleted_at').eq('wear_id', wearId).is('deleted_at', null);
  if (error) throw new Error(error.message);
  return (data ?? []) as Versioned[];
}

export const NOTE_MAX = 500;

export async function saveRating(wearId: string, { look, feel, comfort, warmth, note }: RatingInput): Promise<void> {
  const now = Date.now();
  const values = { look, feel, comfort, warmth, note: note.trim().slice(0, NOTE_MAX) };
  const [current] = await liveRatings(wearId);
  const { error } = current
    ? await supabase.from('ratings').update({ ...values, updated_at: nextVersion(current, now) }).eq('id', current.id)
    : await supabase.from('ratings').insert({ id: createId(now), created_at: now, updated_at: now, deleted_at: null, wear_id: wearId, ...values });
  if (error) throw new Error(error.message);
}

/** The outfit stays in the history. */
export async function deleteRating(wearId: string): Promise<void> {
  const now = Date.now();
  for (const row of await liveRatings(wearId)) {
    const version = nextVersion(row, now);
    const { error } = await supabase.from('ratings').update({ deleted_at: version, updated_at: version }).eq('id', row.id);
    if (error) throw new Error(error.message);
  }
}
