import type { GarmentDetails } from '@oevfits/core/wardrobe/types';

import type { PhotoFiles } from '../add/photoFiles';
import { supabase } from '../supabase';
import { removeFiles, uploadPhoto } from './addPiece';
import { createId, next, type Versioned } from './wear';

/**
 * Changing and deleting a piece, written to the cloud as the phone would push it
 * (src/wardrobe/storage/store.ts), so the phone pulls it like a change from another phone. Nothing is
 * really deleted from the tables: a deleted row stays, marked, so that every phone hears about it.
 */

const COLUMN: Record<keyof GarmentDetails, string> = {
  name: 'name', category: 'category', seasons: 'seasons', warmth: 'warmth', pattern: 'pattern', colors: 'colors',
  rainOk: 'rain_ok', occasions: 'occasions', status: 'status', note: 'note',
};
const TRIES = 3;

/**
 * Writes to a live row with a newer version, and returns that version. Null when the row is gone. The
 * cloud silently keeps its own row when that is as new, for example when the phone synced between the
 * read and the write. Then it is read again.
 */
async function change(
  table: 'garments' | 'garment_photos', id: string, valuesFor: (version: number) => Record<string, unknown>,
): Promise<number | null> {
  for (let attempt = 0; attempt < TRIES; attempt += 1) {
    const { data: row, error } = await supabase.from(table).select('id, updated_at, deleted_at').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!row || row.deleted_at !== null) return null;
    const version = next(row as Versioned, Date.now());
    const { data: changed, error: failure } = await supabase.from(table)
      .update({ ...valuesFor(version), updated_at: version }).eq('id', id).select('id');
    if (failure) throw new Error(failure.message);
    if (changed.length > 0) return version;
  }
  throw new Error('The piece kept changing.');
}

/** Only the given fields, so that what the phone changed in the others stays. False when the piece is gone. */
export async function updatePiece(id: string, changes: Partial<GarmentDetails>): Promise<boolean> {
  return (await changeDetails(id, changes)) !== null;
}

function changeDetails(id: string, changes: Partial<GarmentDetails>): Promise<number | null> {
  const values = Object.fromEntries(
    Object.entries(changes).map(([field, value]) => [COLUMN[field as keyof GarmentDetails], value]),
  );
  return change('garments', id, () => values);
}

type PhotoRow = Versioned & { cutout_path: string; thumbnail_path: string; original_path: string };

async function photosOf(garmentId: string): Promise<PhotoRow[]> {
  const { data, error } = await supabase.from('garment_photos')
    .select('id, updated_at, deleted_at, cutout_path, thumbnail_path, original_path').eq('garment_id', garmentId);
  if (error) throw new Error(error.message);
  return data as PhotoRow[];
}

/** Marks photos as deleted, and takes their files out of storage. */
async function retire(userId: string, photos: PhotoRow[]): Promise<void> {
  const live = photos.filter((photo) => photo.deleted_at === null);
  for (const { id } of live) await change('garment_photos', id, (version) => ({ deleted_at: version }));
  await removeFiles(userId, live.flatMap((photo) => [photo.cutout_path, photo.thumbnail_path, photo.original_path]));
}

/** The photo a piece was cut out of. */
export async function downloadOriginal(userId: string, path: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from('garments').download(`${userId}/${path}`);
  if (error) throw new Error(error.message);
  return data;
}

/** Saves the details together with a new photo. False when the piece is gone. */
export async function updatePieceAndPhoto(
  userId: string, id: string, changes: Partial<GarmentDetails>, files: PhotoFiles,
): Promise<boolean> {
  const old = await photosOf(id);
  const photo = await uploadPhoto(userId, id, createId(Date.now()), files);
  try {
    const version = await changeDetails(id, changes);
    if (version === null) {
      await removeFiles(userId, Object.values(photo.paths));
      return false;
    }
    // Newer than every other photo of the piece, also when a clock went back: the newest one shows.
    const at = Math.max(version, ...old.map((row) => next(row, 0)));
    const { error } = await supabase.from('garment_photos').insert({ ...photo.row, created_at: at, updated_at: at, deleted_at: null });
    if (error) throw new Error(error.message);
  } catch (error) {
    await removeFiles(userId, Object.values(photo.paths)).catch(() => undefined);
    throw error;
  }
  // The new photo is in place and wins on every device, so a failure here only leaves the old one behind.
  await retire(userId, old).catch((error: unknown) => console.warn('Could not remove the old photo', error));
  return true;
}

/** Does nothing when the piece is already gone. */
export async function deletePiece(userId: string, id: string): Promise<void> {
  if ((await change('garments', id, (version) => ({ deleted_at: version }))) === null) return;
  // The piece is gone for the owner now. The phone retires the photo of a deleted piece too.
  await photosOf(id).then((photos) => retire(userId, photos))
    .catch((error: unknown) => console.warn('Could not remove the photo', error));
}
