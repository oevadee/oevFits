import type { DeletedGarment } from '@oevfits/core/wardrobe/storage/rows';
import type { Garment, GarmentPhoto } from '@oevfits/core/wardrobe/types';

import type { StoredOutfit, StoredWear } from '@/outfits/storage/backup';
import type { StoredRating } from '@/ratings/storage/backup';


/**
 * Raise this when the manifest changes in a way that a restore must know about.
 * 1: garments (app 0.2.0 with formality and other patterns). 2: also outfits and wears.
 * 3: also ratings and the deleted garments of worn outfits, and no lab items. 1 and 2 may hold
 * `labItems` of the old cutout lab, which a restore ignores.
 */
export const BACKUP_FORMAT_VERSION = 3;

export type BackupContent = {
  garments: Garment[];
  deletedGarments: DeletedGarment[];
  outfits: StoredOutfit[];
  wears: StoredWear[];
  ratings: StoredRating[];
};

export type BackupManifest = BackupContent & {
  format: 'oevfits-backup';
  formatVersion: number;
  appVersion: string;
  /** ISO 8601, UTC. */
  exportedAt: string;
  /** Photos that the data mentions but the phone no longer had. */
  missingPhotos: string[];
};

/** The files of one photo: the cutout and the thumbnail, which the screens show, then the original. */
export type PhotoFiles = [cutout: string, thumbnail: string, original: string];

export const filesOf = (
  { cutoutPath, thumbnailPath, originalPath }: Pick<GarmentPhoto, 'cutoutPath' | 'thumbnailPath' | 'originalPath'>,
): PhotoFiles => [cutoutPath, thumbnailPath, originalPath];

/** Every photo of the garments. The backup keeps the same relative paths. */
export function photoPaths(garments: Garment[]): string[] {
  return garments.flatMap(({ photo }) => filesOf(photo));
}

export function buildManifest(
  { garments, deletedGarments, outfits, wears, ratings }: BackupContent,
  info: { appVersion: string; exportedAt: Date; missingPhotos: string[] },
): BackupManifest {
  return {
    format: 'oevfits-backup',
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion: info.appVersion,
    exportedAt: info.exportedAt.toISOString(),
    missingPhotos: info.missingPhotos,
    garments,
    deletedGarments,
    outfits,
    wears,
    ratings,
  };
}

/** Uses the date on the phone, which is the one the user expects to see. */
export function backupName(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `oevfits-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
