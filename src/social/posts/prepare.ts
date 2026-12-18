import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { resolveUri } from '@/wardrobe/storage';

/** Copies of cutouts stay small: a post shows them at most a phone's width. */
const CUTOUT_MAX = 720;
/** About 300 KB for a photo of the outfit. */
const PHOTO_MAX = 1440;
const PHOTO_QUALITY = 0.7;

export type Prepared = { uri: string; width: number; height: number };

async function render(uri: string, max: number, format: SaveFormat, compress: number, size?: { width: number; height: number }): Promise<Prepared> {
  const context = ImageManipulator.manipulate(uri);
  try {
    // Only ever smaller. Without the size, the photo is read first to learn it.
    if (!size || Math.max(size.width, size.height) > max) {
      context.resize(!size || size.width >= size.height ? { width: max } : { height: max });
    }
    const image = await context.renderAsync();
    try {
      const saved = await image.saveAsync({ format, compress });
      return { uri: saved.uri, width: saved.width, height: saved.height };
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

/** A smaller copy of a garment's cutout, with its transparency. */
export const prepareCutout = (cutoutPath: string, size: { width: number; height: number }) =>
  render(resolveUri(cutoutPath), CUTOUT_MAX, SaveFormat.WEBP, 0.85, size);

/** A photo of the outfit from the camera or the library, as a JPEG of about 300 KB. */
export async function preparePhoto(uri: string, size?: { width: number; height: number }): Promise<Prepared> {
  return render(uri, PHOTO_MAX, SaveFormat.JPEG, PHOTO_QUALITY, size);
}

/** Cache files: iOS would remove them eventually anyway. */
export function discard(uri: string): void {
  try {
    new File(uri).delete();
  } catch {
    // Already gone.
  }
}
