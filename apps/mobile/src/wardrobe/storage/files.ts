import type { GarmentPhoto, NewGarment } from '@oevfits/core/wardrobe/types';
import { Directory, File, Paths } from 'expo-file-system';

import { removeStoredDir } from '@/db/files';


export const GARMENTS_DIR = 'garments';
export const garmentDir = (garmentId: string) => `${GARMENTS_DIR}/${garmentId}`;
export const photoDir = (garmentId: string, photoId: string) =>
  `${garmentDir(garmentId)}/${photoId}`;

/** Copies the cache files into a new folder. Leaves no photo behind if a copy fails. */
export async function storePhoto(
  garmentId: string, photoId: string, photo: NewGarment['photo'],
): Promise<GarmentPhoto> {
  const dir = photoDir(garmentId, photoId);
  const stored: GarmentPhoto = {
    cutoutPath: `${dir}/cutout.${photo.format}`,
    thumbnailPath: `${dir}/thumbnail.png`,
    originalPath: `${dir}/original.jpg`,
    width: photo.width,
    height: photo.height,
  };
  try {
    new Directory(Paths.document, dir).create({ intermediates: true, idempotent: true });
    await new File(photo.cutoutUri).copy(new File(Paths.document, stored.cutoutPath));
    await new File(photo.thumbnailUri).copy(new File(Paths.document, stored.thumbnailPath));
    await new File(photo.originalUri).copy(new File(Paths.document, stored.originalPath));
  } catch (error) {
    removeStoredDir(dir);
    throw error;
  }
  return stored;
}
