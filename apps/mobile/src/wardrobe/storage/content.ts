import { toDetails, type DeletedGarment } from '@oevfits/core/wardrobe/storage/rows';
import type { Garment, Pattern } from '@oevfits/core/wardrobe/types';

import { parseOutfit, parseWear } from '@/outfits/storage/backup';
import { parseRating } from '@/ratings/storage/backup';

import { BACKUP_FORMAT_VERSION, type BackupContent } from './manifest';
import { isFields, isId, isTime, toEntries, toPhoto, type Fields } from './validate';

/** Why a file cannot be restored at all. */
export type BackupProblem = 'not-a-backup' | 'damaged' | 'newer-app';

export class BackupError extends Error {
  constructor(readonly problem: BackupProblem) {
    super(`This backup cannot be restored: ${problem}`);
    this.name = 'BackupError';
  }
}

/** Patterns of app 0.2.0, mapped as in the database migration. */
const OLD_PATTERNS: Record<string, Pattern> = {
  striped: 'pattern', checked: 'pattern', other: 'pattern', print: 'graphic',
};

function parseGarment(value: Fields): Garment | null {
  const { id, createdAt, updatedAt, pattern } = value;
  const photo = isFields(value.photo) ? toPhoto('garments', value.photo) : null;
  if (!isId(id) || !isTime(createdAt) || !isTime(updatedAt) || !photo) return null;
  const details = toDetails({
    ...value,
    pattern: typeof pattern === 'string' && Object.hasOwn(OLD_PATTERNS, pattern) ? OLD_PATTERNS[pattern] : pattern,
  });
  return { ...details, id, createdAt, updatedAt, photo };
}

function parseDeletedGarment(value: Fields): DeletedGarment | null {
  const { id, createdAt, updatedAt, deletedAt } = value;
  if (!isId(id) || !isTime(createdAt) || !isTime(updatedAt) || !isTime(deletedAt)) return null;
  const { category, warmth } = toDetails(value);
  return { id, createdAt, updatedAt, deletedAt, category, warmth };
}

export type ParsedBackup = BackupContent & {
  /** In ms, or null when the backup does not say. */
  exportedAt: number | null;
  /** Garments that are too damaged to restore. */
  unreadable: number;
};

/** Reads a manifest of any known version. Everything in it is checked, as anyone can edit the file. */
export function parseManifest(json: string): ParsedBackup {
  let manifest: unknown;
  try {
    manifest = JSON.parse(json);
  } catch {
    throw new BackupError('damaged');
  }
  if (!isFields(manifest) || manifest.format !== 'oevfits-backup') throw new BackupError('not-a-backup');
  const { formatVersion } = manifest;
  if (!Number.isSafeInteger(formatVersion) || (formatVersion as number) < 1) throw new BackupError('damaged');
  if ((formatVersion as number) > BACKUP_FORMAT_VERSION) throw new BackupError('newer-app');
  if (!Array.isArray(manifest.garments)) throw new BackupError('damaged');

  const garments = toEntries(manifest.garments, parseGarment);
  const exportedAt = Date.parse(String(manifest.exportedAt));
  return {
    exportedAt: isTime(exportedAt) ? exportedAt : null,
    garments: garments.entries,
    unreadable: garments.unreadable,
    deletedGarments: toEntries(manifest.deletedGarments, parseDeletedGarment).entries,
    outfits: toEntries(manifest.outfits, parseOutfit).entries,
    wears: toEntries(manifest.wears, parseWear).entries,
    ratings: toEntries(manifest.ratings, parseRating).entries,
  };
}
