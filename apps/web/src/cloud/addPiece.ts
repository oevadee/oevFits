import { toDetails } from '@oevfits/core/wardrobe/storage/rows';
import type { GarmentDetails } from '@oevfits/core/wardrobe/types';

import type { PhotoFiles } from '../add/photoFiles';
import { supabase } from '../supabase';
import { createId } from './wear';

/**
 * Saves a new piece from the web exactly as the iPhone would push it: the three photo files in the
 * private `garments` bucket under the owner's folder, then a `garments` row and a `garment_photos`
 * row with the phone's columns and paths. The phone pulls both by rev and downloads the files, like a
 * piece added on another phone. Only the owner can read or write any of it (RLS and storage policies).
 */

const BUCKET = 'garments';

type StoredPhoto = {
  paths: { cutout: string; thumbnail: string; original: string };
  /** The rest of its `garment_photos` row. */
  row: Record<string, unknown>;
};

export async function removeFiles(userId: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(BUCKET).remove(paths.map((path) => `${userId}/${path}`));
  check(error);
}

/** Uploads the three files of a new photo. Files first: a row the phone pulls before them would show a missing photo. */
export async function uploadPhoto(userId: string, garmentId: string, photoId: string, files: PhotoFiles): Promise<StoredPhoto> {
  const dir = `garments/${garmentId}/${photoId}`;
  const paths = {
    cutout: `${dir}/cutout.${files.format}`,
    thumbnail: `${dir}/thumbnail.png`,
    original: `${dir}/original.jpg`,
  };
  const uploads: [string, Blob, string][] = [
    [paths.thumbnail, files.thumbnail, 'image/png'],
    [paths.cutout, files.cutout, files.format === 'webp' ? 'image/webp' : 'image/png'],
    [paths.original, files.original, 'image/jpeg'],
  ];
  const sent: string[] = [];
  try {
    for (const [path, blob, contentType] of uploads) {
      const { error } = await supabase.storage.from(BUCKET).upload(`${userId}/${path}`, blob, { contentType, upsert: false });
      check(error);
      sent.push(path);
    }
  } catch (error) {
    // Nothing points at the files yet, so they can go. What failed first is what counts.
    await removeFiles(userId, sent).catch(() => undefined);
    throw error;
  }
  return {
    paths,
    row: {
      id: photoId, garment_id: garmentId, cutout_path: paths.cutout, thumbnail_path: paths.thumbnail,
      original_path: paths.original, width: files.width, height: files.height,
    },
  };
}

export type SavedPiece = { garmentId: string; photoId: string };

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function addPiece(userId: string, details: GarmentDetails, files: PhotoFiles): Promise<SavedPiece> {
  const now = Date.now();
  const garmentId = createId(now);
  const photoId = createId(now);
  const photo = await uploadPhoto(userId, garmentId, photoId, files);

  // The same clean-up the phone applies to anything it stores, so both read the piece alike.
  const clean = toDetails(details);
  const { error: garmentError } = await supabase.from('garments').insert({
    id: garmentId, created_at: now, updated_at: now, deleted_at: null,
    name: clean.name.trim(), category: clean.category, seasons: clean.seasons, warmth: clean.warmth, pattern: clean.pattern,
    colors: clean.colors, rain_ok: clean.rainOk, occasions: clean.occasions, status: clean.status, note: clean.note.trim(),
  });
  if (garmentError) {
    await removeFiles(userId, Object.values(photo.paths)).catch(() => undefined);
    throw new Error(garmentError.message);
  }

  const { error: photoError } = await supabase.from('garment_photos').insert({
    ...photo.row, created_at: now, updated_at: now, deleted_at: null,
  });
  if (photoError) {
    // A piece without a photo would be broken on every device: take the garment back out.
    await supabase.from('garments').update({ deleted_at: Date.now(), updated_at: Date.now() }).eq('id', garmentId);
    throw new Error(photoError.message);
  }
  return { garmentId, photoId };
}
