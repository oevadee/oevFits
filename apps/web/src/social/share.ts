import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { fitted } from '@oevfits/core/wardrobe/photo/cutoutGeometry';
import { describeFeels, describeRain } from '@oevfits/core/weather/describe';
import type { DayWeather } from '@oevfits/core/weather/types';

import { blobOf, canvasOf } from '../add/photoFiles';
import { fetchSharedDay, type PostItem, type PostWeather, type SharedDay, sharePost, unsharePost } from '../cloud/social';
import { createId } from '../cloud/wear';
import { loadSnapshot } from '../plan/cloudStore';
import { supabase } from '../supabase';

/**
 * Sharing what was worn on a day, as the phone does it (src/social/posts/shared.ts and prepare.ts):
 * smaller copies of the cutouts go to the posts bucket, so friends never reach the wardrobe. Only the
 * outfit of that one day is ever shared, and only when its owner asks.
 */
const CUTOUT_MAX = 720;
const CUTOUT_QUALITY = 0.85;
const PHOTO_MAX = 1440;
const PHOTO_QUALITY = 0.7;
const POSTS = 'posts';

/** An error whose message is meant for the person. */
export class ShareError extends Error {}

export const shareWords = (error: unknown): string =>
  error instanceof ShareError ? error.message : 'The outfit could not be shared. Check your connection and try again.';

async function smaller(file: Blob, max: number, type: 'image/webp' | 'image/jpeg', quality: number) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { width, height } = fitted(bitmap.width, bitmap.height, max);
    const [canvas, context] = canvasOf(width, height);
    if (type === 'image/jpeg') {
      // JPEG has no transparency: a transparent PNG would otherwise turn black.
      context.fillStyle = '#FFFFFF';
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(bitmap, 0, 0, width, height);
    return { blob: await blobOf(canvas, type, quality), width, height };
  } finally {
    bitmap.close();
  }
}

const weatherOf = (weather: Partial<DayWeather> | null | undefined): PostWeather | null => {
  if (typeof weather?.feelsDay !== 'number') return null;
  const day = { rainChance: 0, wet: false, code: null, source: 'forecast', ...weather } as DayWeather;
  return { feelsDay: Math.round(day.feelsDay), text: `${describeFeels(day)} \u00B7 ${describeRain(day)}` };
};

async function upload(path: string, blob: Blob): Promise<void> {
  // Safari cannot write WebP and gives PNG back. The posts bucket takes both; the name stays .webp,
  // because share_post accepts only that, and pictures are read by their content.
  const { error } = await supabase.storage.from(POSTS).upload(path, blob, { contentType: blob.type, upsert: false });
  if (error) throw new Error(error.message);
}

/** Files nothing points at any more. Left behind when this fails, which costs only a little room. */
async function removeFiles(paths: string[]): Promise<void> {
  if (paths.length > 0) await supabase.storage.from(POSTS).remove(paths).catch(() => undefined);
}

/**
 * Shares one worn day. Sharing it again replaces the post; its hearts and comments stay. `photo`
 * undefined keeps the photo the post has, null takes it away.
 */
export async function shareDay(input: {
  userId: string; date: string; wearId: string; weather?: DayWeather | null; photo?: Blob | null;
}): Promise<SharedDay> {
  const { userId, date, wearId, photo } = input;
  const [snapshot, before] = await Promise.all([loadSnapshot(), photo === undefined ? fetchSharedDay(date) : null]);

  // Only the outfit that is on screen, never another one that the phone chose meanwhile.
  const wear = snapshot.wears.find(({ id }) => id === wearId);
  const outfit = wear && snapshot.outfits.find(({ id }) => id === wear.outfitId);
  if (!wear || !outfit) throw new ShareError('What you wore that day has changed. Reload the page and try again.');
  const byId = new Map(snapshot.garments.map((garment) => [garment.id, garment]));
  const garments = outfit.items.flatMap(({ garmentId }) => byId.get(garmentId) ?? []);
  if (garments.length === 0) throw new ShareError('The clothes you wore were deleted from your wardrobe since.');
  if (garments.some((garment) => !garment.photo.cutoutPath)) {
    throw new ShareError('A piece of this outfit has no photo here yet. Open the iPhone app to sync it, then try again.');
  }

  const folder = `${userId}/${date}-${createId(Date.now())}`;
  const uploaded: string[] = [];
  try {
    // Settled, not raced: when one piece fails, the others must be done before their files are removed.
    const copies = await Promise.allSettled(garments.map(async (garment, index): Promise<PostItem> => {
      const { data, error } = await supabase.storage.from('garments').download(`${userId}/${garment.photo.cutoutPath}`);
      if (error) throw new Error(error.message);
      const { blob, width, height } = await smaller(data, CUTOUT_MAX, 'image/webp', CUTOUT_QUALITY);
      const path = `${folder}/${index}.webp`;
      uploaded.push(path);
      await upload(path, blob);
      return {
        slot: CATEGORY_INFO[garment.category].slot, category: garment.category, colors: garment.colors.slice(0, 3),
        pattern: garment.pattern, warmth: garment.warmth, path, width, height,
      };
    }));
    const items = copies.map((copy) => {
      if (copy.status === 'rejected') throw copy.reason;
      return copy.value;
    });
    let photoPath = before?.photoPath ?? null;
    if (photo) {
      const { blob } = await smaller(photo, PHOTO_MAX, 'image/jpeg', PHOTO_QUALITY).catch(() => {
        throw new ShareError('This browser cannot open that photo. Try a JPEG or PNG.');
      });
      photoPath = `${folder}/photo.jpg`;
      uploaded.push(photoPath);
      await upload(photoPath, blob);
    }
    const weather = weatherOf(wear.weather as Partial<DayWeather> | null) ?? weatherOf(input.weather);
    const { id, stale } = await sharePost({ date, items, weather, photoPath });
    void removeFiles(stale);
    return { postId: id, photoPath };
  } catch (error) {
    void removeFiles(uploaded);
    throw error;
  }
}

/** Takes the post of a day back, with its hearts, comments and files. */
export async function unshareDay(date: string): Promise<void> {
  void removeFiles(await unsharePost(date));
}
