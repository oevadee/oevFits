import type { SqlDb } from '@oevfits/core/db/sql';
import type { Rating } from '@oevfits/core/ratings/types';

import { getDb } from '@/db/db';
import { isNewer } from '@/outfits/storage/backup';
import { isId, isTime, type Fields } from '@/wardrobe/storage/validate';

import { toRatingInput } from './rows';

export { notifyRatings } from './store';

export type StoredRating = Rating & { wearId: string };

/** The ratings of these wears, for a backup. */
export async function listStoredRatings(wears: readonly { id: string }[]): Promise<StoredRating[]> {
  const ids = new Set(wears.map(({ id }) => id));
  const rows = await (await getDb()).getAllAsync<Fields>(
    `SELECT id, wear_id AS wearId, created_at AS createdAt, updated_at AS updatedAt,
       look, feel, comfort, warmth, note
     FROM ratings WHERE deleted_at IS NULL ORDER BY created_at, id`,
    [],
  );
  return rows.flatMap((row) => parseRating(row) ?? []).filter(({ wearId }) => ids.has(wearId));
}

/** Reads a rating from a backup. Null when it cannot be used. */
export function parseRating(value: Fields): StoredRating | null {
  const { id, wearId, createdAt, updatedAt } = value;
  const input = toRatingInput(value);
  if (!input || !isId(id) || !isId(wearId) || !isTime(createdAt) || !isTime(updatedAt)) return null;
  return { ...input, id, wearId, createdAt, updatedAt };
}

/** The phone's own rating of a wear stays, as does anything it changed or deleted later. */
async function isWanted(db: SqlDb, rating: StoredRating): Promise<boolean> {
  const other = await db.getFirstAsync(
    'SELECT id FROM ratings WHERE wear_id = ? AND id <> ? AND deleted_at IS NULL',
    [rating.wearId, rating.id],
  );
  return other === null && (await isNewer(db, 'ratings', rating));
}

const isWorn = async (db: SqlDb, wearId: string): Promise<boolean> =>
  (await db.getFirstAsync('SELECT id FROM wears WHERE id = ? AND deleted_at IS NULL', [wearId])) !== null;

/** Whether a restore would change anything. `returning` are the wears that it brings back first. */
export async function ratingNeedsRestore(rating: StoredRating, returning: ReadonlySet<string>): Promise<boolean> {
  const db = await getDb();
  return (returning.has(rating.wearId) || (await isWorn(db, rating.wearId))) && (await isWanted(db, rating));
}

/** Adds a rating, or updates an older one. Returns false when nothing changed or its wear is gone. */
export async function restoreRating(rating: StoredRating): Promise<boolean> {
  return (await getDb()).transaction(async (tx) => {
    if (!(await isWorn(tx, rating.wearId)) || !(await isWanted(tx, rating))) return false;
    const { changes } = await tx.runAsync(
      `INSERT INTO ratings (id, created_at, updated_at, wear_id, look, feel, comfort, warmth, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         updated_at = excluded.updated_at, look = excluded.look, feel = excluded.feel,
         comfort = excluded.comfort, warmth = excluded.warmth, note = excluded.note, deleted_at = NULL
       WHERE wear_id = excluded.wear_id`,
      [
        rating.id, rating.createdAt, rating.updatedAt, rating.wearId,
        rating.look, rating.feel, rating.comfort, rating.warmth, rating.note,
      ],
    );
    return changes > 0;
  });
}
