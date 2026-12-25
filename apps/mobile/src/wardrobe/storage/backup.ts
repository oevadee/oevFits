import { ANY_STATUS } from '@oevfits/core/wardrobe/types';
import Constants from 'expo-constants';
import { Directory, File, Paths } from 'expo-file-system';
import { zipDirectory } from 'garment-cutout';

import { listStoredOutfits } from '@/outfits/storage/backup';
import { listStoredRatings } from '@/ratings/storage/backup';

import { backupName, buildManifest, photoPaths, type BackupContent } from './manifest';
import { listGarments } from './store';

/** `missingPhotos` counts files. */
export type BackupResult = { uri: string; bytes: number; garments: number; missingPhotos: number };

/** Returns false when the photo is gone. Other problems, such as a full disk, throw. */
async function copyPhoto(path: string, folder: Directory): Promise<boolean> {
  const source = new File(Paths.document, path);
  if (!source.exists) return false;
  const target = new File(folder, path);
  new Directory(folder, path.slice(0, path.lastIndexOf('/'))).create({
    intermediates: true,
    idempotent: true,
  });
  try {
    await source.copy(target);
    return true;
  } catch (error) {
    // Deleted in the app while the backup was running.
    if (!source.exists) return false;
    throw error;
  }
}

async function createBackup(): Promise<BackupResult> {
  const exportedAt = new Date();
  const name = backupName(exportedAt);
  const garments = await listGarments({ statuses: ANY_STATUS });
  const { deletedGarments, outfits, wears } = await listStoredOutfits();
  const content: BackupContent = {
    garments, deletedGarments, outfits, wears, ratings: await listStoredRatings(wears),
  };
  const work = new Directory(Paths.cache, 'backup');
  try {
    // An earlier export may have been interrupted.
    if (work.exists) work.delete();
    const folder = new Directory(work, name);
    folder.create({ intermediates: true });

    const missingPhotos: string[] = [];
    // One at a time, to keep memory low with hundreds of photos.
    for (const path of photoPaths(content.garments)) {
      if (!(await copyPhoto(path, folder))) missingPhotos.push(path);
    }
    const appVersion = Constants.expoConfig?.version ?? 'unknown';
    const manifest = buildManifest(content, { appVersion, exportedAt, missingPhotos });
    await new File(folder, 'manifest.json').write(JSON.stringify(manifest, null, 2));

    const { uri, bytes } = await zipDirectory(folder.uri, name);
    return { uri, bytes, garments: garments.length, missingPhotos: missingPhotos.length };
  } finally {
    try {
      if (work.exists) work.delete();
    } catch (error) {
      console.warn('Could not delete the backup folder', error);
    }
  }
}

let running: Promise<BackupResult> | null = null;

/** Zips all garments, outfits and ratings, with the photos. Calls during an export share its result. */
export function exportBackup(): Promise<BackupResult> {
  running ??= createBackup().finally(() => {
    running = null;
  });
  return running;
}
