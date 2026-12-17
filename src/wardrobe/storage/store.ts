import { createChanges } from '@/db/changes';
import { getDb } from '@/db/db';
import { countMissing, discardCacheFiles, removeStoredDir } from '@/db/files';
import { createId } from '@/db/id';

import { STATUSES, type Category, type Garment, type GarmentDetails, type GarmentPhoto, type NewGarment } from '../types';
import { garmentDir, photoDir, storePhoto } from './files';
import { createMatcher, DEFAULT_STATUSES, type GarmentFilter } from './filter';
import { photoPaths } from './manifest';
import { listPhotoMarks } from './marks';
import {
  emptyCounts,
  insertGarment,
  insertPhoto,
  photoTime,
  retirePhoto,
  selectGarment,
  selectGarments,
  softDeleteGarment,
  updateDetails,
} from './rows';

const { subscribe, notify } = createChanges();
export { notify as notifyGarments, subscribe };

function discardSources(photo: NewGarment['photo']): void {
  discardCacheFiles([photo.cutoutUri, photo.thumbnailUri, photo.originalUri]);
}

/** Moves the cache files into permanent storage, then saves the garment. */
export async function addGarment(input: NewGarment): Promise<Garment> {
  const { photo, ...details } = input;
  const now = Date.now();
  const id = createId(now);
  const photoId = createId(now);
  let stored: GarmentPhoto;
  try {
    stored = await storePhoto(id, photoId, photo);
    const db = await getDb();
    await db.transaction(async (tx) => {
      await insertGarment(tx, id, details, now);
      await insertPhoto(tx, photoId, id, stored, now);
    });
  } catch (error) {
    removeStoredDir(garmentDir(id));
    throw error;
  }
  // Only now, so a failed save can be retried with the same cache files.
  discardSources(photo);
  notify();
  return { ...details, id, createdAt: now, updatedAt: now, photo: stored };
}

/** Resolves to false when the garment no longer exists. */
export async function updateGarment(
  id: string, patch: Partial<GarmentDetails>,
): Promise<boolean> {
  const updated = await updateDetails(await getDb(), id, patch, Date.now());
  if (updated) notify();
  return updated;
}

/** Resolves to false when the garment no longer exists. The new cache files are then kept. */
export async function replacePhoto(id: string, photo: NewGarment['photo']): Promise<boolean> {
  const db = await getDb();
  if (!(await selectGarment(db, id))) return false;
  const now = Date.now();
  const photoId = createId(now);
  const stored = await storePhoto(id, photoId, photo);
  let replaced: { oldPhotoId: string | null } | null;
  try {
    replaced = await db.transaction(async (tx) => {
      // The garment may have been deleted while the files were copied.
      if (!(await updateDetails(tx, id, {}, now))) return null;
      const oldPhotoId = await retirePhoto(tx, id, now);
      await insertPhoto(tx, photoId, id, stored, await photoTime(tx, id, now));
      return { oldPhotoId };
    });
  } catch (error) {
    removeStoredDir(photoDir(id, photoId));
    throw error;
  }
  if (!replaced) {
    removeStoredDir(garmentDir(id));
    return false;
  }
  if (replaced.oldPhotoId) removeStoredDir(photoDir(id, replaced.oldPhotoId));
  discardSources(photo);
  notify();
  return true;
}

/** Does nothing when the garment is already gone. */
export async function deleteGarment(id: string): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  const deleted = await db.transaction(async (tx) => {
    if (!(await softDeleteGarment(tx, id, now))) return false;
    await retirePhoto(tx, id, now);
    return true;
  });
  if (!deleted) return;
  removeStoredDir(garmentDir(id));
  notify();
}

export async function getGarment(id: string): Promise<Garment | null> {
  return selectGarment(await getDb(), id);
}

/** Newest first. */
export async function listGarments(filter: GarmentFilter = {}): Promise<Garment[]> {
  const statuses = filter.statuses?.length ? filter.statuses : DEFAULT_STATUSES;
  const garments = await selectGarments(await getDb(), statuses, filter.category);
  return garments.filter(createMatcher(filter));
}

/** Counts every category, with the same defaults as `listGarments`. */
export async function countGarments(
  filter: Omit<GarmentFilter, 'category'> = {},
): Promise<Record<Category, number>> {
  const counts = emptyCounts();
  for (const { category } of await listGarments(filter)) counts[category] += 1;
  return counts;
}

/** How many photo files of saved garments are gone. Each garment has three. Those on their way from the cloud are not. */
export async function getMissingPhotoCount(): Promise<number> {
  const garments = await listGarments({ statuses: [...STATUSES] });
  const marks = await listPhotoMarks(await getDb());
  const isArriving = ({ photo }: Garment) => marks.get(photo.cutoutPath.split('/')[2] ?? '') === 'arriving';
  return countMissing(photoPaths(garments.filter((garment) => !isArriving(garment))));
}
