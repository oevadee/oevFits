import type { SqlDb } from '@oevfits/core/db/sql';

/**
 * A photo of a garment from the cloud: 'arriving' until its files are on this phone, 'gone' when the
 * cloud does not have them all either. Every other photo has no mark.
 */
export type PhotoMark = 'arriving' | 'gone';

const PREFIX = 'photo:';

export async function markPhoto(db: SqlDb, photoId: string, mark: PhotoMark | null): Promise<void> {
  if (mark === null) await db.runAsync('DELETE FROM sync_state WHERE key = ?', [PREFIX + photoId]);
  else await db.runAsync('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)', [PREFIX + photoId, mark]);
}

/** By photo id. */
export async function listPhotoMarks(db: SqlDb): Promise<Map<string, PhotoMark>> {
  const rows = await db.getAllAsync<{ key: string; value: PhotoMark }>(
    "SELECT key, value FROM sync_state WHERE key LIKE 'photo:%'",
    [],
  );
  return new Map(rows.map(({ key, value }) => [key.slice(PREFIX.length), value]));
}
