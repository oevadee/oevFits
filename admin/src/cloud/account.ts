import type { SaveProfileResult } from 'oev-design-system/tokens';

import { supabase } from '../supabase';
import { createId } from './wear';

/** The name, username and picture of the login, the same in every oev app. Null is never chosen. */
export type Me = { name: string | null; username: string | null; avatarPath: string | null };

export async function fetchMe(): Promise<Me> {
  const { data, error } = await supabase.rpc('my_profile');
  if (error) throw new Error(error.message);
  const { displayName, username, avatarPath } = data as { displayName: string | null; username: string | null; avatarPath: string | null };
  return { name: displayName, username, avatarPath };
}

/**
 * Somebody who chose a username in another oev app has none of the rows that friends in oevFits go by: nobody finds
 * them, and nobody sees what they share. Claiming the same username makes that row, and changes nothing when it is there.
 */
export async function joinWith(username: string): Promise<void> {
  const { error } = await supabase.rpc('claim_username', { p_username: username });
  if (error) throw new Error(error.message);
}

const RESULTS: readonly SaveProfileResult[] = ['ok', 'taken', 'bad-username', 'bad-name'];

export async function saveMe({ name, username }: { name: string; username: string }): Promise<SaveProfileResult> {
  const { data, error } = await supabase.rpc('save_profile', { p_username: username, p_display_name: name });
  if (error) return navigator.onLine ? 'unavailable' : 'offline';
  return RESULTS.find((result) => result === data) ?? 'unavailable';
}

/** Square, and small: as on the phone (src/social/account/avatar.ts). */
const SIZE = 512;
const QUALITY = 0.8;
const BUCKET = 'avatars';

/** The middle of the photo, as a JPEG of SIZE by SIZE. */
async function square(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const context = canvas.getContext('2d')!;
    context.imageSmoothingQuality = 'high';
    // JPEG has no transparency: a transparent PNG would otherwise turn black.
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, SIZE, SIZE);
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the picture'))), 'image/jpeg', QUALITY));
  } finally {
    bitmap.close();
  }
}

/** Tries once. A file left behind costs a few KB and nothing else. */
const removeQuietly = (path: string) => void supabase.storage.from(BUCKET).remove([path]).catch(() => undefined);

async function setPath(path: string | null): Promise<void> {
  const { data, error } = await supabase.rpc('set_avatar', { p_path: path });
  if (error) throw new Error(error.message);
  if (typeof data === 'string' && data) removeQuietly(data);
}

export type AvatarResult = 'ok' | 'unreadable' | 'failed';

export async function setAvatar(userId: string, file: Blob): Promise<AvatarResult> {
  let picture: Blob;
  try {
    picture = await square(file);
  } catch {
    return 'unreadable';
  }
  const path = `${userId}/${createId(Date.now())}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, picture, { contentType: 'image/jpeg', upsert: false });
  if (error) return 'failed';
  try {
    await setPath(path);
    return 'ok';
  } catch {
    removeQuietly(path);
    return 'failed';
  }
}

/** Back to the first letter of the name. */
export const removeAvatar = (): Promise<AvatarResult> => setPath(null).then(() => 'ok' as const, () => 'failed' as const);

/** The other apps that this login is for, such as oevPets. Null when there was no answer. */
export async function otherApps(): Promise<string[] | null> {
  const { data, error } = await supabase.rpc('my_other_apps');
  return error ? null : (data as string[]);
}

/**
 * Deletes everything oevFits has in the cloud. The login goes too when no other app uses it, or when the person leaves
 * `everywhere`. False when nothing says that it worked.
 */
export async function deleteAccount(everywhere: boolean): Promise<boolean> {
  const { error } = await supabase.functions.invoke('delete-account', { body: { app: 'fits', everywhere } });
  return !error;
}
