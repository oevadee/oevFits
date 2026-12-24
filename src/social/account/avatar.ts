import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';

import { createId } from '@/db/id';
import { avatarFiles, callCloud, getSyncStatus, type CloudCallProblem } from '@/sync';

import { problemOf } from '../problems';

import { avatarChanged } from './profile';

/** Square, and small: a picture is never shown larger than this. */
const SIZE = 512;
const QUALITY = 0.8;

export type AvatarSource = 'library' | 'camera';
export type AvatarResult = 'ok' | 'cancelled' | CloudCallProblem;

/** A square photo the owner chose. Null when they cancel or did not allow the camera. */
type Picked = { uri: string; width: number; height: number };

async function pick(source: AvatarSource): Promise<Picked | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
  if (source === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) {
      Alert.alert('No access to the camera', 'Allow oevFits to use the camera in the Settings app.');
      return null;
    }
  }
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? undefined : result.assets[0];
  return asset ? { uri: asset.uri, width: asset.width, height: asset.height } : null;
}

/** A JPEG of SIZE by SIZE, cut to the middle if the picker gave something not quite square. */
async function square({ uri, width, height }: Picked): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  try {
    const side = Math.min(width, height);
    if (side > 0 && width !== height) {
      context.crop({ originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2), width: side, height: side });
    }
    context.resize({ width: SIZE, height: SIZE });
    const image = await context.renderAsync();
    try {
      return (await image.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY })).uri;
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

function discard(uri: string): void {
  try {
    new File(uri).delete();
  } catch {
    // Already gone.
  }
}

/** Tries once. A file left behind costs a few KB and nothing else. */
const removeQuietly = (paths: (string | null)[]): Promise<void> =>
  avatarFiles.remove(paths.filter((path): path is string => !!path)).catch(() => undefined);

/** Lets the owner choose a photo, and makes it their profile picture. */
export async function pickAndSetAvatar(source: AvatarSource = 'library'): Promise<AvatarResult> {
  const picked = await pick(source);
  if (!picked) return 'cancelled';
  const asker = getSyncStatus().userId;
  let made: string | null = null;
  let uploaded: string | null = null;
  try {
    made = await square(picked);
    uploaded = await avatarFiles.upload(`${createId(Date.now())}.jpg`, new File(made));
    const old = await callCloud<string | null>('set_avatar', { p_path: uploaded });
    avatarChanged(asker, uploaded);
    uploaded = null;
    if (old) void removeQuietly([old]);
  } catch (error) {
    if (uploaded) void removeQuietly([uploaded]);
    if (!(error instanceof Error && error.name === 'CloudCallError')) console.warn('Could not set the profile picture', error);
    return problemOf(error);
  } finally {
    if (made) discard(made);
  }
  return 'ok';
}

/** Back to the first letter of the name. */
export async function removeAvatar(): Promise<Exclude<AvatarResult, 'cancelled'>> {
  const asker = getSyncStatus().userId;
  try {
    const old = await callCloud<string | null>('set_avatar', { p_path: null });
    avatarChanged(asker, null);
    if (old) void removeQuietly([old]);
  } catch (error) {
    return problemOf(error);
  }
  return 'ok';
}
