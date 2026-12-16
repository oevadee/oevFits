import { Directory, File, Paths } from 'expo-file-system';

import { removeStoredDir } from '@/db/files';

import type { LabItem, NewLabItem } from '../types';

type ItemPaths = Pick<LabItem, 'cutoutPath' | 'thumbnailPath' | 'originalPath'>;

export const itemDir = (id: string) => `lab/${id}`;

/** Copies the cache files into the item's folder. Leaves nothing behind if a copy fails. */
export async function storeFiles(id: string, input: NewLabItem): Promise<ItemPaths> {
  const paths: ItemPaths = {
    cutoutPath: `lab/${id}/cutout.${input.format}`,
    thumbnailPath: `lab/${id}/thumbnail.png`,
    originalPath: `lab/${id}/original.jpg`,
  };
  try {
    new Directory(Paths.document, itemDir(id)).create({ intermediates: true, idempotent: true });
    await new File(input.cutoutUri).copy(new File(Paths.document, paths.cutoutPath));
    await new File(input.thumbnailUri).copy(new File(Paths.document, paths.thumbnailPath));
    await new File(input.originalUri).copy(new File(Paths.document, paths.originalPath));
  } catch (error) {
    removeStoredDir(itemDir(id));
    throw error;
  }
  return paths;
}

/** Folders where a capture leaves photos, masks and drafts that saving does not clean up. */
const CAPTURE_CACHES = ['GarmentCutout', 'ImagePicker', 'ImageManipulator', 'Camera'];

/** Empties the capture folders. Call at startup only, when no capture can be using them. */
export function clearCaptureCache(): void {
  for (const name of CAPTURE_CACHES) {
    try {
      const dir = new Directory(Paths.cache, name);
      if (dir.exists) dir.delete();
    } catch (error) {
      console.warn(`Could not clear the ${name} cache`, error);
    }
  }
}

export function countMissingFiles(items: LabItem[]): number {
  return items
    .flatMap((item) => [item.cutoutPath, item.thumbnailPath, item.originalPath])
    .filter((path) => !new File(Paths.document, path).exists).length;
}
