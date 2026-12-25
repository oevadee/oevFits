import type { SqlValue } from '@oevfits/core/db/sql';
import type { OutfitItem } from '@oevfits/core/outfits/types';
import { toDetails } from '@oevfits/core/wardrobe/storage/rows';
import { CATEGORIES, PATTERNS, STATUSES } from '@oevfits/core/wardrobe/types';

import { parseOutfit, parseWear } from '@/outfits/storage/backup';
import { parseRating } from '@/ratings/storage/backup';
import { isId, isTime, toPhoto, type Fields } from '@/wardrobe/storage/validate';

import type { SyncKind } from './types';

type Base = { id: string; created_at: number; updated_at: number; deleted_at: number | null };
/** A row as the phone stores it: 0 or 1 for a boolean, text for JSON. */
export type LocalRow = Base & Record<string, SqlValue>;
/** An outfit's items live in their own table. They never change. Other kinds have none. */
export type Entry = { row: LocalRow; items: OutfitItem[] };
/** A row as the cloud has it, without user_id and rev. */
export type CloudRow = Record<string, unknown>;

/** The columns besides those of Base, in the cloud and on the phone alike. */
export const COLUMNS: Record<SyncKind, readonly string[]> = {
  garments: ['name', 'category', 'seasons', 'warmth', 'pattern', 'colors', 'rain_ok', 'occasions', 'status', 'note'],
  garment_photos: ['garment_id', 'cutout_path', 'thumbnail_path', 'original_path', 'width', 'height'],
  outfits: ['date', 'position', 'outcome', 'score', 'breakdown', 'rare'],
  wears: ['date', 'outfit_id', 'weather'],
  ratings: ['wear_id', 'look', 'feel', 'comfort', 'warmth', 'note'],
};
export const BASE_COLUMNS = ['id', 'created_at', 'updated_at', 'deleted_at'] as const;

const JSON_COLUMNS = ['seasons', 'colors', 'occasions', 'breakdown', 'weather'];
const BOOLEAN_COLUMNS = ['rain_ok', 'rare'];

/** Deleting counts as a change. */
export const versionOf = ({ updated_at, deleted_at }: Base): number => Math.max(updated_at, deleted_at ?? 0);

export function toCloud(kind: SyncKind, { row, items }: Entry): CloudRow {
  const cloud: CloudRow = {};
  for (const column of [...BASE_COLUMNS, ...COLUMNS[kind]]) {
    const value = row[column] ?? null;
    if (JSON_COLUMNS.includes(column)) cloud[column] = value === null ? null : JSON.parse(String(value));
    else cloud[column] = BOOLEAN_COLUMNS.includes(column) ? value === 1 : value;
  }
  if (kind === 'outfits') cloud.items = items.map(({ slot, garmentId }) => ({ slot, garmentId }));
  return cloud;
}

const FILE = /^garments\/([A-Za-z0-9_-]{1,64})\/([A-Za-z0-9_-]{1,64})\/(?:cutout\.(?:webp|png)|thumbnail\.png|original\.jpg)$/;

/** A path from the cloud becomes a file on the phone, so it must be exactly where that photo belongs. */
function isPathOf(path: string, name: string, garmentId: string, photoId: string): boolean {
  const match = FILE.exec(path);
  return match?.[1] === garmentId && match[2] === photoId && path.includes(`/${name}.`);
}

const isOneOf = (known: readonly string[], value: unknown) => known.some((item) => item === value);

/** The columns of a kind as the phone stores them, or null when the row cannot be used. */
function parse(kind: SyncKind, value: Fields): { columns: Record<string, SqlValue>; items?: OutfitItem[] } | null {
  const { id, created_at: createdAt, updated_at: updatedAt } = value;
  const base = { id, createdAt, updatedAt };
  switch (kind) {
    case 'garments': {
      // Written by a newer app. Replacing what this one does not know would spoil it for that app.
      if (!isOneOf(CATEGORIES, value.category) || !isOneOf(PATTERNS, value.pattern) || !isOneOf(STATUSES, value.status)) return null;
      const { rainOk, seasons, colors, occasions, ...rest } = toDetails({ ...value, rainOk: value.rain_ok });
      return {
        columns: {
          ...rest, seasons: JSON.stringify(seasons), colors: JSON.stringify(colors), occasions: JSON.stringify(occasions),
          rain_ok: Number(rainOk),
        },
      };
    }
    case 'garment_photos': {
      const garmentId = value.garment_id;
      const photo = toPhoto('garments', {
        cutoutPath: value.cutout_path, thumbnailPath: value.thumbnail_path, originalPath: value.original_path,
        width: value.width, height: value.height,
      });
      if (!photo || !isId(garmentId) || !isId(id)) return null;
      const { cutoutPath, thumbnailPath, originalPath, width, height } = photo;
      if (
        !isPathOf(cutoutPath, 'cutout', garmentId, id) || !isPathOf(thumbnailPath, 'thumbnail', garmentId, id) ||
        !isPathOf(originalPath, 'original', garmentId, id)
      ) return null;
      return {
        columns: {
          garment_id: garmentId, cutout_path: cutoutPath, thumbnail_path: thumbnailPath, original_path: originalPath,
          width, height,
        },
      };
    }
    case 'outfits': {
      const outfit = parseOutfit({ ...value, ...base });
      if (!outfit) return null;
      const { date, position, outcome, score, breakdown, rare, items } = outfit;
      return { columns: { date, position, outcome, score, breakdown: JSON.stringify(breakdown), rare: Number(rare) }, items };
    }
    case 'wears': {
      const wear = parseWear({ ...value, ...base, outfitId: value.outfit_id });
      if (!wear) return null;
      const { date, outfitId, weather } = wear;
      return { columns: { date, outfit_id: outfitId, weather: weather && JSON.stringify(weather) } };
    }
    case 'ratings': {
      const rating = parseRating({ ...value, ...base, wearId: value.wear_id });
      if (!rating) return null;
      const { wearId, look, feel, comfort, warmth, note } = rating;
      return { columns: { wear_id: wearId, look, feel, comfort, warmth, note } };
    }
  }
}

/** Checks a row from the cloud, like one from a backup file. Null when it cannot be used. */
export function fromCloud(kind: SyncKind, value: Fields): Entry | null {
  const { id, created_at, updated_at, deleted_at } = value;
  if (!isId(id) || !isTime(created_at) || !isTime(updated_at) || !(deleted_at === null || isTime(deleted_at))) return null;
  const parsed = parse(kind, value);
  if (!parsed) return null;
  const row: LocalRow = { id, created_at, updated_at, deleted_at };
  for (const column of COLUMNS[kind]) row[column] = parsed.columns[column] ?? null;
  return { row, items: parsed.items ?? [] };
}

/** Whether two versions of a row with the same time say the same. */
export function isSame(kind: SyncKind, local: Entry, remote: Entry): boolean {
  // Nobody sees what a deleted row says, and a backup keeps only part of it.
  if (local.row.deleted_at !== null && remote.row.deleted_at !== null) return true;
  // What the phone holds goes through the same checks, so that only a real difference counts.
  const own = fromCloud(kind, toCloud(kind, local));
  if (!own) return true;
  const content = ({ row, items }: Entry) =>
    JSON.stringify([row.deleted_at === null, COLUMNS[kind].map((column) => row[column]), items]);
  return content(own) === content(remote);
}
