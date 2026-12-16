import { Directory, Paths } from 'expo-file-system';

import { getDb } from '@/db/db';
import { removeStoredDir } from '@/db/files';

import { garmentDir, GARMENTS_DIR } from './files';

const DAY = 24 * 60 * 60 * 1000;

/** When the folder last changed. Infinity when unknown, so that it counts as new. */
function changedAt(dir: Directory): number {
  const { creationTime, modificationTime } = dir.info();
  return Math.max(creationTime ?? 0, modificationTime ?? 0) || Infinity;
}

/**
 * Removes garment folders that a crash left behind: no live garment, and older than a day.
 * Call at startup. Never throws.
 */
export async function sweepOrphans(): Promise<void> {
  try {
    const root = new Directory(Paths.document, GARMENTS_DIR);
    if (!root.exists) return;
    const rows = await (await getDb()).getAllAsync<{ id: string; deleted: number }>(
      'SELECT id, deleted_at IS NOT NULL AS deleted FROM garments',
      [],
    );
    // Photos without a single row point to a lost database. Those photos are all that is left.
    if (rows.length === 0) return;
    const live = new Set(rows.filter((row) => !row.deleted).map((row) => row.id));
    const limit = Date.now() - DAY;
    for (const entry of root.list()) {
      if (!(entry instanceof Directory) || live.has(entry.name)) continue;
      if (changedAt(entry) < limit) removeStoredDir(garmentDir(entry.name));
    }
  } catch (error) {
    console.warn('Could not clean up garment folders', error);
  }
}
