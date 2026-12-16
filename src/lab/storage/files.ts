import { Directory, File, Paths } from 'expo-file-system';

import type { LabItem, NewLabItem } from '../types';

type ItemPaths = Pick<LabItem, 'cutoutPath' | 'thumbnailPath' | 'originalPath'>;

const itemDir = (id: string) => new Directory(Paths.document, 'lab', id);

/** Absolute URI for a stored path. Never save the result: the app's folder moves on reinstall. */
export function resolveUri(relativePath: string): string {
  return new File(Paths.document, relativePath).uri;
}

/** Copies the cache files into the item's folder. Leaves nothing behind if a copy fails. */
export async function storeFiles(id: string, input: NewLabItem): Promise<ItemPaths> {
  const paths: ItemPaths = {
    cutoutPath: `lab/${id}/cutout.${input.format}`,
    thumbnailPath: `lab/${id}/thumbnail.png`,
    originalPath: `lab/${id}/original.jpg`,
  };
  try {
    itemDir(id).create({ intermediates: true, idempotent: true });
    await new File(input.cutoutUri).copy(new File(Paths.document, paths.cutoutPath));
    await new File(input.thumbnailUri).copy(new File(Paths.document, paths.thumbnailPath));
    await new File(input.originalUri).copy(new File(Paths.document, paths.originalPath));
  } catch (error) {
    removeFiles(id);
    throw error;
  }
  return paths;
}

/** Deletes the item's folder. Never throws: a leftover file is harmless. */
export function removeFiles(id: string): void {
  try {
    const dir = itemDir(id);
    if (dir.exists) dir.delete();
  } catch (error) {
    console.warn(`Could not delete the files of lab item ${id}`, error);
  }
}

/** Deletes the cache files of a saved item. Anything outside the cache is left alone. */
export function discardCacheFiles(input: NewLabItem): void {
  const cache = `${Paths.cache.uri.replace(/\/+$/, '')}/`;
  for (const uri of [input.cutoutUri, input.thumbnailUri, input.originalUri]) {
    if (!uri.startsWith(cache)) continue;
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // iOS clears the cache by itself when space runs low.
    }
  }
}

/** Folders where a capture leaves photos, masks and drafts that saving does not clean up. */
const CAPTURE_CACHES = ['GarmentCutout', 'ImagePicker', 'ImageManipulator'];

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
