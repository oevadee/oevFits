import { cleanUsername } from '@/social/username';

import { supabase } from '../supabase';
import { createId } from './wear';

/** The username and picture that friends see, through the same calls as the phone (src/social). */
export type Account = { username: string; displayName: string; avatarPath: string | null };

export async function fetchAccount(): Promise<Account | null> {
  const { data, error } = await supabase.rpc('my_account');
  if (error) throw new Error(error.message);
  const row = (data as { username: string; display_name: string | null; avatar_path: string | null }[] | null)?.[0];
  return row ? { username: row.username, displayName: row.display_name ?? '', avatarPath: row.avatar_path || null } : null;
}

/** Null when it worked, or else why not. */
export async function claimUsername(typed: string): Promise<string | null> {
  const name = cleanUsername(typed);
  const { data, error } = await supabase.rpc('claim_username', { p_username: name });
  if (error) return 'Could not save it. Try again.';
  if (data === 'taken') return `@${name} is taken. Try another.`;
  return data === 'ok' ? null : 'Only letters a to z, digits, _ and .';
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
