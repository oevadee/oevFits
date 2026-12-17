import { Directory, Paths } from 'expo-file-system';

import { getDb } from '@/db/db';
import { removeStoredDir } from '@/db/files';

import { garmentDir, GARMENTS_DIR, photoDir } from './files';
import { listPhotoMarks } from './marks';

const DAY = 24 * 60 * 60 * 1000;

const subfolders = (dir: Directory) =>
  dir.list().filter((entry): entry is Directory => entry instanceof Directory);

/** When the folder last changed. Infinity when unknown, so that it counts as new. */
function changedAt(dir: Directory): number {
  const { creationTime, modificationTime } = dir.info();
  return Math.max(creationTime ?? 0, modificationTime ?? 0) || Infinity;
}

/** Test photos of the cutout lab, which app versions up to 0.4.0 had. */
const OLD_LAB_DIR = 'lab';

/**
 * Removes the files of the old cutout lab, and what a crash left behind, once that is a day old:
 * folders of deleted garments, and photos of a live garment that are not its current one. A garment
 * folder that the database does not know stays, because its photos may be all that is left of a lost
 * database. While the current photo is still arriving from the cloud, the older ones stay too.
 * Call at startup. Never throws.
 */
export async function sweepOrphans(): Promise<void> {
  try {
    // Migrates first, so the rows of the lab are gone before its files are.
    const db = await getDb();
    removeStoredDir(OLD_LAB_DIR);
    const root = new Directory(Paths.document, GARMENTS_DIR);
    if (!root.exists) return;
    const rows = await db.getAllAsync<{
      id: string;
      deleted: number;
      photoId: string | null;
    }>(
      `SELECT g.id, g.deleted_at IS NOT NULL AS deleted, p.id AS photoId
       FROM garments g LEFT JOIN garment_photos p ON p.garment_id = g.id AND p.deleted_at IS NULL`,
      [],
    );
    const garments = new Map(rows.map((row) => [row.id, row]));
    const marks = await listPhotoMarks(db);
    const limit = Date.now() - DAY;
    for (const folder of subfolders(root)) {
      const garment = garments.get(folder.name);
      if (!garment) continue;
      if (garment.deleted) {
        if (changedAt(folder) < limit) removeStoredDir(garmentDir(garment.id));
      } else if (garment.photoId && !marks.has(garment.photoId)) {
        for (const photo of subfolders(folder)) {
          if (photo.name === garment.photoId || changedAt(photo) >= limit) continue;
          removeStoredDir(photoDir(garment.id, photo.name));
        }
      }
    }
  } catch (error) {
    console.warn('Could not clean up garment folders', error);
  }
}
