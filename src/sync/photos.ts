import { Directory, File, Paths } from 'expo-file-system';

import { removeStoredDir } from '@/db/files';
import { createId } from '@/db/id';
import { photoDir } from '@/wardrobe/storage/files';
import { listPhotoMarks, markPhoto } from '@/wardrobe/storage/marks';
import { insertPhoto } from '@/wardrobe/storage/rows';

import type { LocalRow } from './rows';
import type { Run } from './run';

/** Leaves room for the phone itself and for new photos. */
const MIN_FREE_BYTES = 200 * 1024 * 1024;

const COLUMNS = ['thumbnail_path', 'cutout_path', 'original_path'] as const;
const isOnPhone = (path: unknown) => new File(Paths.document, String(path)).exists;
const missingFiles = (row: LocalRow) => COLUMNS.filter((column) => !isOnPhone(row[column]));

const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

async function selectLive(run: Run): Promise<LocalRow[]> {
  return run.db.getAllAsync<LocalRow>(
    `SELECT p.* FROM garment_photos p JOIN garments g ON g.id = p.garment_id
     WHERE p.deleted_at IS NULL AND g.deleted_at IS NULL ORDER BY g.created_at DESC`,
    [],
  );
}

/** Returns false when the cloud does not have the file. */
async function fetchFile(run: Run, row: LocalRow, path: string): Promise<boolean> {
  const dir = photoDir(String(row.garment_id), row.id);
  new Directory(Paths.document, dir).create({ intermediates: true, idempotent: true });
  const part = new File(Paths.document, `${path}.part`);
  if (!(await run.cloud.download(run.user.id, path, part))) return false;
  const isLive = await run.db.getFirstAsync('SELECT id FROM garment_photos WHERE id = ? AND deleted_at IS NULL', [row.id]);
  if (isLive) await part.move(new File(Paths.document, path));
  // Deleted or replaced in the app during the download.
  else removeStoredDir(dir);
  return true;
}

/**
 * Brings the photos here that this phone lacks, first what the screens show and then the originals.
 * Every photo is checked, so a file that was lost on this phone comes back as well.
 */
export async function downloadPhotos(run: Run): Promise<void> {
  await run.db.runAsync(
    `DELETE FROM sync_state WHERE key LIKE 'photo:%'
     AND substr(key, 7) NOT IN (SELECT id FROM garment_photos WHERE deleted_at IS NULL)`,
    [],
  );
  const marks = await listPhotoMarks(run.db);
  const work: LocalRow[] = [];
  for (const [index, row] of (await selectLive(run)).entries()) {
    if (index % 25 === 24) await pause();
    const isComplete = missingFiles(row).length === 0;
    if (isComplete && marks.has(row.id)) await markPhoto(run.db, row.id, null);
    if (!isComplete && marks.get(row.id) !== 'gone') work.push(row);
  }
  for (const columns of [COLUMNS.slice(0, 2), COLUMNS.slice(2)]) {
    for (const row of work) {
      let hasNew = false;
      for (const column of columns) {
        if (isOnPhone(row[column])) continue;
        run.checkpoint();
        if (Paths.availableDiskSpace < MIN_FREE_BYTES) {
          run.isFull = true;
          return;
        }
        if (await fetchFile(run, row, String(row[column]))) hasNew = true;
      }
      // Originals come last, so what is missing now is not in the cloud.
      if (columns.length === 1) await markPhoto(run.db, row.id, missingFiles(row).length === 0 ? null : 'gone');
      if (hasNew) run.changed.add('garment_photos');
      await run.report();
    }
  }
}

/** A stand-in is a matter of this phone and never sent. Any real photo is newer. */
export const STAND_IN = 'standin-';
const STAND_IN_VERSION = 1;

async function revive(run: Run, garmentId: string): Promise<void> {
  const retired = await run.db.getAllAsync<LocalRow>(
    'SELECT * FROM garment_photos WHERE garment_id = ? ORDER BY created_at DESC, id DESC',
    [garmentId],
  );
  const source = retired.find((row) => isOnPhone(row.cutout_path) && isOnPhone(row.thumbnail_path));
  const like = source ?? retired.find((row) => !row.id.startsWith(STAND_IN));
  const id = source ? createId(Date.now()) : `${STAND_IN}${garmentId}`;
  const dir = photoDir(garmentId, id);
  const extension = String(source?.cutout_path).endsWith('.webp') ? 'webp' : 'png';
  const photo = {
    cutoutPath: `${dir}/cutout.${extension}`,
    thumbnailPath: `${dir}/thumbnail.png`,
    originalPath: `${dir}/original.jpg`,
    width: Number(like?.width ?? 900),
    height: Number(like?.height ?? 1200),
  };
  let isSaved = false;
  try {
    if (source) {
      new Directory(Paths.document, dir).create({ intermediates: true, idempotent: true });
      const copies = [
        [source.cutout_path, photo.cutoutPath], [source.thumbnail_path, photo.thumbnailPath],
        [source.original_path, photo.originalPath],
      ] as const;
      for (const [from, to] of copies) {
        const file = new File(Paths.document, String(from));
        if (file.exists) await file.copy(new File(Paths.document, to));
      }
    }
    isSaved = await run.db.transaction(async (tx) => {
      const isNeeded = await tx.getFirstAsync(
        `SELECT id FROM garments WHERE id = ? AND deleted_at IS NULL AND NOT EXISTS (
           SELECT 1 FROM garment_photos WHERE garment_id = garments.id AND deleted_at IS NULL)`,
        [garmentId],
      );
      if (!isNeeded) return false;
      // An earlier stand-in may have been replaced by a photo that is gone now.
      await tx.runAsync('DELETE FROM garment_photos WHERE id = ?', [id]);
      // As old as the photo it replaces, so that a photo taken since then on another phone wins.
      await insertPhoto(tx, id, garmentId, photo, source?.created_at ?? STAND_IN_VERSION);
      if (!source) await markPhoto(tx, id, 'gone');
      return true;
    });
    if (isSaved) run.changed.add('garment_photos');
  } finally {
    if (!isSaved) removeStoredDir(dir);
  }
}

/**
 * A garment without a photo is in no list. That happens when one phone deletes a garment that
 * another one changes later, or when a photo has not reached the cloud. Then it gets a copy of its
 * last photo, or a stand-in without files, which shows the garment as one whose photo is missing.
 */
export async function reviveGarments(run: Run): Promise<void> {
  const rows = await run.db.getAllAsync<{ id: string }>(
    `SELECT id FROM garments WHERE deleted_at IS NULL
     AND id NOT IN (SELECT garment_id FROM garment_photos WHERE deleted_at IS NULL)`,
    [],
  );
  for (const { id } of rows) await revive(run, id);
}
