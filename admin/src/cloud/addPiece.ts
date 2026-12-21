import { toDetails } from '@/wardrobe/storage/rows';
import type { GarmentDetails } from '@/wardrobe/types';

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

export type SavedPiece = { garmentId: string; photoId: string };

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function savePiece(userId: string, details: GarmentDetails, files: PhotoFiles): Promise<SavedPiece> {
  const now = Date.now();
  const garmentId = createId(now);
  const photoId = createId(now);
  const dir = `garments/${garmentId}/${photoId}`;
  const paths = {
    cutout: `${dir}/cutout.${files.format}`,
    thumbnail: `${dir}/thumbnail.png`,
    original: `${dir}/original.jpg`,
  };

  // Files first: a row the phone pulls before its files exist would show a missing photo.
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
      sent.push(`${userId}/${path}`);
    }

    // The same clean-up the phone applies to anything it stores, so both read the piece alike.
    const clean = toDetails({ ...details, colors: details.colors.length ? details.colors : files.colors });
    const { error: garmentError } = await supabase.from('garments').insert({
      id: garmentId, created_at: now, updated_at: now, deleted_at: null,
      name: clean.name.trim(), category: clean.category, seasons: clean.seasons, warmth: clean.warmth, pattern: clean.pattern,
      colors: clean.colors, rain_ok: clean.rainOk, occasions: clean.occasions, status: clean.status, note: clean.note.trim(),
    });
    check(garmentError);
  } catch (error) {
    // Nothing points at the files yet, so they can go.
    if (sent.length) await supabase.storage.from(BUCKET).remove(sent);
    throw error;
  }

  const { error: photoError } = await supabase.from('garment_photos').insert({
    id: photoId, created_at: now, updated_at: now, deleted_at: null, garment_id: garmentId,
    cutout_path: paths.cutout, thumbnail_path: paths.thumbnail, original_path: paths.original,
    width: files.width, height: files.height,
  });
  if (photoError) {
    // A piece without a photo would be broken on every device: take the garment back out.
    await supabase.from('garments').update({ deleted_at: Date.now(), updated_at: Date.now() }).eq('id', garmentId);
    throw new Error(photoError.message);
  }
  return { garmentId, photoId };
}
