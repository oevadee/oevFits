import { File, Paths } from 'expo-file-system';

import { filesOf, type PhotoFiles } from '@/wardrobe/storage/manifest';

import type { LocalRow } from './rows';

/** The files of a row of garment_photos, in the order of `filesOf`: cutout, thumbnail, original. */
export const photoPaths = (row: LocalRow): PhotoFiles =>
  filesOf({ cutoutPath: String(row.cutout_path), thumbnailPath: String(row.thumbnail_path), originalPath: String(row.original_path) });

/** Whether a file, by its path relative to the document directory, is on this phone. */
export const isOnPhone = (path: string): boolean => new File(Paths.document, path).exists;
