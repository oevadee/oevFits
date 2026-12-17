import type { LabItem } from '@/lab/types';

import type { StoredOutfit, StoredWear } from '@/outfits/storage/backup';

import type { Garment } from '../types';

/**
 * Raise this when the manifest changes in a way that a restore must know about.
 * 1: garments (app 0.2.0 with formality and other patterns) and lab items. 2: also outfits and wears.
 */
export const BACKUP_FORMAT_VERSION = 2;

export type BackupContent = {
  garments: Garment[];
  labItems: LabItem[];
  outfits: StoredOutfit[];
  wears: StoredWear[];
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

/** Every photo the content mentions. The backup keeps the same relative paths. */
export function photoPaths({
  garments,
  labItems,
}: Pick<BackupContent, 'garments' | 'labItems'>): string[] {
  return [...garments.map((garment) => garment.photo), ...labItems].flatMap((photo) => [
    photo.cutoutPath,
    photo.thumbnailPath,
    photo.originalPath,
  ]);
}

export function buildManifest(
  { garments, labItems, outfits, wears }: BackupContent,
  info: { appVersion: string; exportedAt: Date; missingPhotos: string[] },
): BackupManifest {
  return {
    format: 'oevfits-backup',
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion: info.appVersion,
    exportedAt: info.exportedAt.toISOString(),
    missingPhotos: info.missingPhotos,
    garments,
    labItems,
    outfits,
    wears,
  };
}

/** Uses the date on the phone, which is the one the user expects to see. */
export function backupName(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `oevfits-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
