import { createChanges } from '@/db/changes';
import { getDb } from '@/db/db';
import { createId } from '@/db/id';
import type { SqlValue } from '@/db/sql';
import { NEXT_VERSION } from '@/db/version';

import type { Rating, RatingInput, WornDay } from '../types';
import { selectDays, toRatingInput, type StoredDay } from './rows';

const { subscribe, notify } = createChanges();
/** Tells about changes to ratings. What was worn changes with the outfits. */
export { subscribe as subscribeRatings, notify as notifyRatings };

/** What learning needs from a day. */
export type RatedDay = StoredDay & { rating: Rating };

async function select(where: string, params: SqlValue[], limit?: number): Promise<StoredDay[]> {
  return (await getDb()).transaction((tx) => selectDays(tx, where, params, limit));
}

const toWornDay = ({ complete: _, ...day }: StoredDay): WornDay => day;

/** Null when nothing was chosen on that date. */
export async function getWornDay(date: string): Promise<WornDay | null> {
  return (await select('w.date = ?', [date])).map(toWornDay)[0] ?? null;
}

/**
 * Newest first. For the next page, pass the date of the last one as `before`.
 * An outfit whose garments are all deleted has no items.
 */
export async function listWornDays({ before, limit = 30 }: { before?: string; limit?: number } = {}): Promise<WornDay[]> {
  const days = await (before === undefined ? select('1', [], limit) : select('w.date < ?', [before], limit));
  return days.map(toWornDay);
}

/** How many days had an outfit chosen, ever. */
export async function countWornDays(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM wears WHERE deleted_at IS NULL', []);
  return row?.n ?? 0;
}

/** Every day on which this garment was worn, newest first. */
export async function listWornDaysWith(garmentId: string): Promise<WornDay[]> {
  const days = await select(
    'EXISTS (SELECT 1 FROM outfit_items x WHERE x.outfit_id = o.id AND x.garment_id = ?)',
    [garmentId],
  );
  return days.map(toWornDay);
}

/** Every day that has a usable rating, newest first. */
export async function listRatedDays(): Promise<RatedDay[]> {
  return (await select('r.id IS NOT NULL', [])).filter((day): day is RatedDay => day.rating !== null);
}

/**
 * The day to ask about: yesterday, or else today, when something was worn and not rated yet.
 * Skips an outfit whose garments are all deleted, as there is nothing left to learn about.
 */
export async function getUnrated(today: string): Promise<WornDay | null> {
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const days = await select('w.date IN (?, ?)', [yesterday, today]);
  const open = days.map(toWornDay).filter(({ rating, outfit }) => rating === null && outfit.items.length > 0);
  return open.at(-1) ?? null;
}

/** Adds the rating of a wear, or changes it. Resolves to false when the wear is gone. */
export async function saveRating(wearId: string, input: RatingInput): Promise<boolean> {
  const rating = toRatingInput(input);
  if (!rating) throw new RangeError('A rating needs three scores from 1 to 5, and how warm it was');
  const { look, feel, comfort, warmth, note } = rating;
  const now = Date.now();
  const saved = await (await getDb()).transaction(async (tx) => {
    if (!(await tx.getFirstAsync('SELECT id FROM wears WHERE id = ? AND deleted_at IS NULL', [wearId]))) return false;
    const { changes } = await tx.runAsync(
      `UPDATE ratings SET updated_at = ${NEXT_VERSION}, look = ?, feel = ?, comfort = ?, warmth = ?, note = ?
       WHERE wear_id = ? AND deleted_at IS NULL`,
      [now, look, feel, comfort, warmth, note, wearId],
    );
    if (changes === 0) {
      await tx.runAsync(
        `INSERT INTO ratings (id, created_at, updated_at, wear_id, look, feel, comfort, warmth, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [createId(now), now, now, wearId, look, feel, comfort, warmth, note],
      );
    }
    return true;
  });
  if (saved) notify();
  return saved;
}

/** Does nothing when the wear has no rating. */
export async function deleteRating(wearId: string): Promise<void> {
  const now = Date.now();
  const { changes } = await (await getDb()).runAsync(
    `UPDATE ratings SET deleted_at = ${NEXT_VERSION}, updated_at = ${NEXT_VERSION}
     WHERE wear_id = ? AND deleted_at IS NULL`,
    [now, now, wearId],
  );
  if (changes > 0) notify();
}
