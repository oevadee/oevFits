import type { Snapshot } from '../plan/cloudStore';
import { supabase } from '../supabase';

/** "Not for me" that still keeps an outfit away. One with a deleted piece could not come back anyway. */
export const countRejected = ({ outfits, deleted }: Snapshot): number =>
  outfits.filter(({ outcome, deletedAt, items }) =>
    outcome === 'rejected' && deletedAt === null && items.every(({ garmentId }) => !deleted.has(garmentId))).length;

const AT_ONCE = 10;

/** Takes back every "Not for me", those of today included. */
export async function restoreRejected(): Promise<void> {
  // A select returns at most 1000 rows. The ones brought back no longer match, so ask until none are left.
  for (;;) {
    const { data, error } = await supabase.from('outfits').select('id, updated_at').eq('outcome', 'rejected').is('deleted_at', null).limit(500);
    if (error) throw new Error(error.message);
    if (data.length === 0) return;
    let changed = 0;
    for (let i = 0; i < data.length; i += AT_ONCE) {
      const results = await Promise.all(data.slice(i, i + AT_ONCE).map(({ id, updated_at }) =>
        supabase.from('outfits').update({ outcome: 'shown', updated_at: Math.max(Date.now(), Number(updated_at) + 1) }).eq('id', id).select('id')));
      for (const { data: rows, error: failure } of results) {
        if (failure) throw new Error(failure.message);
        changed += rows.length;
      }
    }
    if (changed === 0) throw new Error('Nothing changed');
  }
}
