import { Directory, File, Paths } from 'expo-file-system';
import { unzip } from 'garment-cutout';

import { getDb } from '@/db/db';
import { removeStoredDir } from '@/db/files';
import { createId } from '@/db/id';
import { listLabItems } from '@/lab/storage';
import { insertRestoredItem, notifyLabItems } from '@/lab/storage/backup';
import type { LabItem } from '@/lab/types';
import {
  notifyOutfits, outfitNeedsRestore, restoreOutfit, type StoredOutfit, type StoredWear,
} from '@/outfits/storage/backup';

import type { Garment, GarmentPhoto } from '../types';
import { BackupError, parseManifest, type ParsedBackup } from './content';
import { photoDir } from './files';
import { insertPhoto, retirePhoto, selectState, upsertGarment, type GarmentState } from './rows';
import { notifyGarments } from './store';

/** What a restore would do. Pass it to `restoreBackup`, and to `discardBackup` in the end. */
export type BackupPreview = {
  /** When the backup was made, in ms. Null when it does not say. */
  exportedAt: number | null;
  /** Garments that are not on the phone, also those deleted before the backup's last change. */
  added: number;
  /** Garments that are newer in the backup. */
  updated: number;
  /** Garments that only get lost photos back. */
  repaired: number;
  /** Garments that are the same on the phone. */
  unchanged: number;
  /** Garments that were changed or deleted on the phone after the backup. They stay as they are. */
  older: number;
  /** Garments that are too damaged to restore. */
  unreadable: number;
  /** Photo files that will still be missing afterwards, of garments and lab items together. */
  missingPhotos: number;
  labItems: number;
  outfits: number;
  /** For `restoreBackup` only. */
  source: { unpacked: string; folder: string; backup: ParsedBackup };
};

export type RestoreResult = {
  added: number;
  updated: number;
  repaired: number;
  /** The same or newer on the phone. */
  skipped: number;
  /** Could not be saved or read. The phone's own version is untouched, and trying again is safe. */
  failed: number;
  missingPhotos: number;
  labItems: number;
  outfits: number;
};

const KINDS = ['cutoutPath', 'thumbnailPath', 'originalPath'] as const;
type PhotoPaths = Pick<GarmentPhoto, (typeof KINDS)[number]>;
type Sources = Record<(typeof KINDS)[number], File | null>;

const countFiles = (sources: Sources) => KINDS.filter((kind) => sources[kind]).length;

function findFile(root: Directory, path: string): File | null {
  const file = new File(root, path);
  return file.exists ? file : null;
}

/**
 * The files of a photo from the backup. One that the backup lacks may still be on the phone: a path
 * holds the id of its photo, so the same path is always the same picture.
 */
function findSources(folder: string, photo: PhotoPaths): Sources {
  const find = (path: string) => findFile(new Directory(folder), path) ?? findFile(Paths.document, path);
  return {
    cutoutPath: find(photo.cutoutPath),
    thumbnailPath: find(photo.thumbnailPath),
    originalPath: find(photo.originalPath),
  };
}

/** Copies what there is into a new folder, so that no file is ever overwritten. */
async function copySources(dir: string, photo: GarmentPhoto, sources: Sources): Promise<GarmentPhoto> {
  const stored: GarmentPhoto = {
    ...photo,
    cutoutPath: `${dir}/cutout.${photo.cutoutPath.endsWith('.webp') ? 'webp' : 'png'}`,
    thumbnailPath: `${dir}/thumbnail.png`,
    originalPath: `${dir}/original.jpg`,
  };
  new Directory(Paths.document, dir).create({ intermediates: true, idempotent: true });
  for (const kind of KINDS) await sources[kind]?.copy(new File(Paths.document, stored[kind]));
  return stored;
}

type Plan = {
  action: 'added' | 'updated' | 'repaired' | 'unchanged' | 'older';
  /** The files to store as the new photo, or null to keep the phone's. */
  sources: Sources | null;
  missingPhotos: number;
};

/** The rules of a restore. The preview and the restore itself both use them. */
function planGarment(garment: Garment, state: GarmentState | null, folder: string): Plan {
  const isNewer = !state || garment.updatedAt > state.updatedAt;
  if (state?.deleted && !isNewer) return { action: 'older', sources: null, missingPhotos: 0 };

  const sources = findSources(folder, garment.photo);
  const available = countFiles(sources);
  if (!state || state.deleted || !state.photo) {
    const action = !state || state.deleted ? 'added' : isNewer ? 'updated' : 'repaired';
    return { action, sources, missingPhotos: KINDS.length - available };
  }

  const { photo } = state;
  const onPhone = KINDS.filter((kind) => findFile(Paths.document, photo[kind])).length;
  const isSamePhoto = photo.cutoutPath === garment.photo.cutoutPath;
  // A photo on the phone never makes way for one with fewer files.
  const usesBackup = isSamePhoto
    ? available > onPhone
    : available === KINDS.length
      ? isNewer || onPhone < KINDS.length
      : isNewer && available > onPhone;
  const isSameAge = garment.updatedAt === state.updatedAt;
  return {
    action: isNewer ? 'updated' : usesBackup ? 'repaired' : isSameAge ? 'unchanged' : 'older',
    sources: usesBackup ? sources : null,
    missingPhotos: KINDS.length - (usesBackup ? available : onPhone),
  };
}

async function restoreGarment(garment: Garment, folder: string): Promise<Plan> {
  const db = await getDb();
  // The garment may change in the app while its files are copied. Then look again.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const state = await selectState(db, garment.id);
    const plan = planGarment(garment, state, folder);
    if (plan.action === 'unchanged' || plan.action === 'older') return plan;

    const now = Date.now();
    const photoId = createId(now);
    const dir = photoDir(garment.id, photoId);
    let saved = false;
    try {
      const photo = plan.sources && (await copySources(dir, garment.photo, plan.sources));
      saved = await db.transaction(async (tx) => {
        const current = await selectState(tx, garment.id);
        if (JSON.stringify(current) !== JSON.stringify(state)) return false;
        if (plan.action !== 'repaired') await upsertGarment(tx, garment);
        if (photo) {
          // The old files are left to `sweepOrphans`.
          await retirePhoto(tx, garment.id, now);
          await insertPhoto(tx, photoId, garment.id, photo, now);
        }
        return true;
      });
    } finally {
      if (!saved && plan.sources) removeStoredDir(dir);
    }
    if (saved) return plan;
  }
  throw new Error('The garment kept changing');
}

/** Returns how many of its photos are missing. */
async function restoreLabItem(item: LabItem, folder: string): Promise<number> {
  const sources = findSources(folder, item);
  const dir = `lab/${item.id}/${createId(Date.now())}`;
  try {
    const { cutoutPath, thumbnailPath, originalPath } = await copySources(dir, item, sources);
    await insertRestoredItem({ ...item, cutoutPath, thumbnailPath, originalPath });
  } catch (error) {
    removeStoredDir(dir);
    throw error;
  }
  return KINDS.length - countFiles(sources);
}

async function missingLabItems({ labItems }: ParsedBackup): Promise<LabItem[]> {
  if (labItems.length === 0) return [];
  const known = new Set((await listLabItems()).map((item) => item.id));
  return labItems.filter((item) => !known.has(item.id));
}

function outfitsWithWears({ outfits, wears }: ParsedBackup): [StoredOutfit, StoredWear | null][] {
  const byOutfit = new Map(wears.map((wear) => [wear.outfitId, wear]));
  return outfits.map((outfit) => {
    const wear = byOutfit.get(outfit.id);
    return [outfit, wear?.date === outfit.date ? wear : null];
  });
}

/** The folder with the manifest: usually one inside the unpacked folder, as iOS packs it. */
function findRoot(unpacked: Directory): Directory {
  const roots = [unpacked, ...unpacked.list().filter((entry) => entry instanceof Directory)];
  const root = roots.find((folder) => new File(folder, 'manifest.json').exists);
  if (!root) throw new BackupError('not-a-backup');
  return root;
}

function deleteFolder(uri: string): void {
  try {
    const folder = new Directory(uri);
    if (folder.exists) folder.delete();
  } catch (error) {
    // It is in the cache, so iOS or the next start of the app deletes it.
    console.warn('Could not delete the unpacked backup', error);
  }
}

async function unpack(uri: string): Promise<Directory> {
  try {
    // A new folder each time: an earlier restore may still be reading its own.
    return new Directory((await unzip(uri, `restore-${createId(Date.now())}`)).uri);
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code === 'ERR_CUTOUT_UNZIP') {
      console.warn('Could not unpack the backup', error);
      throw new BackupError('damaged');
    }
    throw error;
  }
}

/**
 * Unpacks a backup and compares it with the phone. Changes nothing. Always call `discardBackup`
 * in the end, as the unpacked files take as much space as all photos.
 * Throws a `BackupError` when the file itself is the problem.
 */
export async function inspectBackup(uri: string): Promise<BackupPreview> {
  const unpacked = await unpack(uri);
  try {
    const root = findRoot(unpacked);
    const backup = parseManifest(await new File(root, 'manifest.json').text());
    const folder = root.uri;
    const preview: BackupPreview = {
      exportedAt: backup.exportedAt,
      added: 0, updated: 0, repaired: 0, unchanged: 0, older: 0, labItems: 0, outfits: 0,
      unreadable: backup.unreadable,
      missingPhotos: 0,
      source: { unpacked: unpacked.uri, folder, backup },
    };
    const db = await getDb();
    for (const garment of backup.garments) {
      const plan = planGarment(garment, await selectState(db, garment.id), folder);
      preview[plan.action] += 1;
      preview.missingPhotos += plan.missingPhotos;
    }
    for (const item of await missingLabItems(backup)) {
      preview.labItems += 1;
      preview.missingPhotos += KINDS.length - countFiles(findSources(folder, item));
    }
    for (const [outfit, wear] of outfitsWithWears(backup)) {
      if (await outfitNeedsRestore(outfit, wear)) preview.outfits += 1;
    }
    return preview;
  } catch (error) {
    deleteFolder(unpacked.uri);
    throw error;
  }
}

/** Deletes the unpacked files of a preview, after a restore or instead of one. Never throws. */
export function discardBackup({ source }: BackupPreview): void {
  deleteFolder(source.unpacked);
}

/**
 * Adds what the phone lacks and updates what is newer in the backup. Never deletes anything, and
 * never replaces anything newer. Every garment is saved on its own, so one that fails does not stop
 * the rest, and an interrupted restore can simply be repeated.
 */
export async function restoreBackup(
  { source: { folder, backup }, unreadable }: BackupPreview,
  onProgress?: (done: number, total: number) => void,
): Promise<RestoreResult> {
  if (!new File(folder, 'manifest.json').exists) throw new Error('The unpacked backup is gone');
  const result: RestoreResult = {
    added: 0, updated: 0, repaired: 0, skipped: 0, failed: unreadable, missingPhotos: 0, labItems: 0, outfits: 0,
  };
  const attempt = async (what: string, task: () => Promise<void>) => {
    try {
      await task();
    } catch (error) {
      console.warn(`Could not restore ${what}`, error);
      result.failed += 1;
    }
  };
  try {
    const labItems = await missingLabItems(backup);
    const total = backup.garments.length + labItems.length;
    let done = 0;
    // One at a time, to keep memory low with hundreds of photos.
    for (const garment of backup.garments) {
      await attempt(`garment ${garment.id}`, async () => {
        const { action, missingPhotos } = await restoreGarment(garment, folder);
        result[action === 'unchanged' || action === 'older' ? 'skipped' : action] += 1;
        result.missingPhotos += missingPhotos;
      });
      onProgress?.(++done, total);
    }
    for (const item of labItems) {
      await attempt(`lab item ${item.id}`, async () => {
        result.missingPhotos += await restoreLabItem(item, folder);
        result.labItems += 1;
      });
      onProgress?.(++done, total);
    }
    // After the garments, which they refer to.
    for (const [outfit, wear] of outfitsWithWears(backup)) {
      await attempt(`outfit ${outfit.id}`, async () => {
        if (await restoreOutfit(outfit, wear)) result.outfits += 1;
      });
    }
  } finally {
    if (result.added + result.updated + result.repaired > 0) notifyGarments();
    if (result.labItems > 0) notifyLabItems();
    if (result.outfits > 0) notifyOutfits();
  }
  return result;
}
