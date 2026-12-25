import type { SqlDb, SqlValue } from '../../db/sql';
import { NEXT_VERSION } from '../../db/version';

import { seasonsFor } from '../categories';
import {
  CATEGORIES, OCCASIONS, PATTERNS, SEASONS, STATUSES,
  type Category, type Garment, type GarmentColor, type GarmentDetails, type GarmentPhoto,
  type Level, type Status,
} from '../types';

const DETAIL_COLUMNS = {
  name: 'name',
  category: 'category',
  seasons: 'seasons',
  warmth: 'warmth',
  pattern: 'pattern',
  colors: 'colors',
  rainOk: 'rain_ok',
  occasions: 'occasions',
  status: 'status',
  note: 'note',
} as const satisfies Record<keyof GarmentDetails, string>;

const DETAILS = Object.keys(DETAIL_COLUMNS) as (keyof GarmentDetails)[];

const SELECT = `SELECT g.*, p.cutout_path, p.thumbnail_path, p.original_path, p.width, p.height
  FROM garments g JOIN garment_photos p ON p.garment_id = g.id AND p.deleted_at IS NULL
  WHERE g.deleted_at IS NULL`;

type GarmentRow = Record<
  | 'id' | 'created_at' | 'updated_at' | (typeof DETAIL_COLUMNS)[keyof GarmentDetails]
  | 'cutout_path' | 'thumbnail_path' | 'original_path' | 'width' | 'height',
  SqlValue
>;

function toSql(value: GarmentDetails[keyof GarmentDetails]): SqlValue {
  if (typeof value === 'boolean') return Number(value);
  return Array.isArray(value) ? JSON.stringify(value) : value;
}

function oneOf<T>(allowed: readonly T[], value: unknown, fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function toLevel(value: unknown): Level {
  return Math.min(5, Math.max(1, Math.round(Number(value)) || 3)) as Level;
}

function toList(json: SqlValue): unknown[] {
  try {
    const value: unknown = JSON.parse(String(json));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function isColor(value: unknown): value is GarmentColor {
  if (typeof value !== 'object' || value === null) return false;
  const { hex, share } = value as Partial<Record<keyof GarmentColor, unknown>>;
  return (
    typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex) &&
    typeof share === 'number' && share >= 0 && share <= 1
  );
}

/** Keeps a garment of an unknown category visible, so it can be corrected by hand. */
const FALLBACK_CATEGORY: Category = 'tshirt';

/** Replaces anything unusable by a safe value, so that one bad field does not cost the garment. */
export function toDetails(values: Partial<Record<keyof GarmentDetails, unknown>>): GarmentDetails {
  const { name, seasons, colors, occasions, note } = values;
  const category = oneOf(CATEGORIES, values.category, FALLBACK_CATEGORY);
  return {
    name: typeof name === 'string' ? name : '',
    category,
    seasons: seasonsFor(category, SEASONS.filter((season) => Array.isArray(seasons) && seasons.includes(season))),
    warmth: toLevel(values.warmth),
    pattern: oneOf(PATTERNS, values.pattern, 'solid'),
    colors: (Array.isArray(colors) ? colors : [])
      .filter(isColor)
      .map(({ hex, share }) => ({ hex, share })),
    rainOk: values.rainOk === true,
    // In the order of the list, so that the same tags are always stored the same way.
    occasions: OCCASIONS.filter((occasion) => Array.isArray(occasions) && occasions.includes(occasion)),
    status: oneOf(STATUSES, values.status, 'available'),
    note: typeof note === 'string' ? note : '',
  };
}

export function fromRow(row: GarmentRow): Garment {
  return {
    ...toDetails({
      ...row,
      seasons: toList(row.seasons),
      colors: toList(row.colors),
      occasions: toList(row.occasions),
      rainOk: row.rain_ok === 1,
    }),
    id: String(row.id),
    createdAt: Number(row.created_at) || 0,
    updatedAt: Number(row.updated_at) || 0,
    photo: {
      cutoutPath: String(row.cutout_path),
      thumbnailPath: String(row.thumbnail_path),
      originalPath: String(row.original_path),
      width: Number(row.width) || 1,
      height: Number(row.height) || 1,
    },
  };
}

export async function insertGarment(
  db: SqlDb, id: string, details: GarmentDetails, now: number,
): Promise<void> {
  const columns = ['id', 'created_at', 'updated_at', ...DETAILS.map((key) => DETAIL_COLUMNS[key])];
  await db.runAsync(
    `INSERT INTO garments (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    [id, now, now, ...DETAILS.map((key) => toSql(details[key]))],
  );
}

export async function insertPhoto(
  db: SqlDb, id: string, garmentId: string, photo: GarmentPhoto, now: number,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO garment_photos (id, garment_id, created_at, updated_at,
       cutout_path, thumbnail_path, original_path, width, height)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, garmentId, now, now,
      photo.cutoutPath, photo.thumbnailPath, photo.originalPath, photo.width, photo.height,
    ],
  );
}

/** Changes the given fields and the update time. Returns false when there is no such garment. */
export async function updateDetails(
  db: SqlDb, id: string, patch: Partial<GarmentDetails>, now: number,
): Promise<boolean> {
  const values = DETAILS.flatMap((key) => {
    const value = patch[key];
    return value === undefined ? [] : [{ column: DETAIL_COLUMNS[key], value: toSql(value) }];
  });
  const { changes } = await db.runAsync(
    `UPDATE garments SET ${[`updated_at = ${NEXT_VERSION}`, ...values.map((v) => `${v.column} = ?`)].join(', ')}
     WHERE id = ? AND deleted_at IS NULL`,
    [now, ...values.map((v) => v.value), id],
  );
  return changes > 0;
}

/** Saves a garment from a backup with its own times, over an older one or a deleted one. */
export async function upsertGarment(db: SqlDb, garment: Garment): Promise<void> {
  const { id, createdAt, updatedAt } = garment;
  const details = DETAILS.map((key) => DETAIL_COLUMNS[key]);
  const columns = ['id', 'created_at', 'updated_at', ...details];
  await db.runAsync(
    `INSERT INTO garments (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})
     ON CONFLICT (id) DO UPDATE SET deleted_at = NULL,
       ${['updated_at', ...details].map((c) => `${c} = excluded.${c}`).join(', ')}
     WHERE excluded.updated_at > garments.updated_at`,
    [id, createdAt, updatedAt, ...DETAILS.map((key) => toSql(garment[key]))],
  );
}

/** A deleted garment that a worn outfit still refers to. Nothing else about it is kept in a backup. */
export type DeletedGarment = Pick<Garment, 'id' | 'createdAt' | 'updatedAt' | 'category' | 'warmth'> & { deletedAt: number };

/** Adds a garment as deleted. One that is known already, deleted or not, stays as it is. */
export async function insertDeletedGarment(db: SqlDb, garment: DeletedGarment): Promise<void> {
  const details = toDetails(garment);
  const columns = ['id', 'created_at', 'updated_at', 'deleted_at', ...DETAILS.map((key) => DETAIL_COLUMNS[key])];
  await db.runAsync(
    `INSERT INTO garments (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})
     ON CONFLICT (id) DO NOTHING`,
    [garment.id, garment.createdAt, garment.updatedAt, garment.deletedAt, ...DETAILS.map((key) => toSql(details[key]))],
  );
}

/** What a restore must know about a garment, also when it has been deleted. */
export type GarmentState = {
  /** Deleting counts as a change. */
  updatedAt: number;
  deleted: boolean;
  /** `isArriving`: its files are still on their way from the cloud. */
  photo: (Pick<GarmentPhoto, 'cutoutPath' | 'thumbnailPath' | 'originalPath'> & { isArriving: boolean }) | null;
};

export async function selectState(db: SqlDb, id: string): Promise<GarmentState | null> {
  const row = await db.getFirstAsync<Record<string, SqlValue>>(
    `SELECT g.updated_at, g.deleted_at, p.cutout_path, p.thumbnail_path, p.original_path,
       EXISTS (SELECT 1 FROM sync_state WHERE key = 'photo:' || p.id AND value = 'arriving') AS is_arriving
     FROM garments g LEFT JOIN garment_photos p ON p.garment_id = g.id AND p.deleted_at IS NULL
     WHERE g.id = ?`,
    [id],
  );
  return row && {
    updatedAt: Math.max(Number(row.updated_at), Number(row.deleted_at)),
    deleted: row.deleted_at !== null,
    photo: row.cutout_path === null ? null : {
      cutoutPath: String(row.cutout_path),
      thumbnailPath: String(row.thumbnail_path),
      originalPath: String(row.original_path),
      isArriving: row.is_arriving === 1,
    },
  };
}

/**
 * A time for a new photo, also when the clock went back. It is later than that of every other one, and
 * not before the last edit of the garment, which is the time that a photo from a backup gets.
 */
export async function photoTime(db: SqlDb, garmentId: string, now: number): Promise<number> {
  const row = await db.getFirstAsync<{ last: number | null }>(
    `SELECT MAX(at) AS last FROM (
       SELECT MAX(updated_at, COALESCE(deleted_at, 0)) AS at FROM garment_photos WHERE garment_id = ?
       UNION ALL SELECT updated_at FROM garments WHERE id = ?)`,
    [garmentId, garmentId],
  );
  return Math.max(now, Number(row?.last ?? 0) + 1);
}

/** Marks the current photo as deleted and returns its id. */
export async function retirePhoto(
  db: SqlDb, garmentId: string, now: number,
): Promise<string | null> {
  const row = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM garment_photos WHERE garment_id = ? AND deleted_at IS NULL',
    [garmentId],
  );
  if (!row) return null;
  await db.runAsync(
    `UPDATE garment_photos SET deleted_at = ${NEXT_VERSION}, updated_at = ${NEXT_VERSION} WHERE id = ?`,
    [now, now, row.id],
  );
  return row.id;
}

/** Returns false when there is no such garment. */
export async function softDeleteGarment(db: SqlDb, id: string, now: number): Promise<boolean> {
  const { changes } = await db.runAsync(
    `UPDATE garments SET deleted_at = ${NEXT_VERSION}, updated_at = ${NEXT_VERSION}
     WHERE id = ? AND deleted_at IS NULL`,
    [now, now, id],
  );
  return changes > 0;
}

export async function selectGarment(db: SqlDb, id: string): Promise<Garment | null> {
  const row = await db.getFirstAsync<GarmentRow>(`${SELECT} AND g.id = ?`, [id]);
  return row && fromRow(row);
}

/** Newest first. The id settles ties, so the order never changes between reads. */
export async function selectGarments(
  db: SqlDb, statuses: readonly Status[], category?: Category,
): Promise<Garment[]> {
  const rows = await db.getAllAsync<GarmentRow>(
    `${SELECT} AND g.status IN (${statuses.map(() => '?').join(', ')})
       ${category ? 'AND g.category = ?' : ''}
     ORDER BY g.created_at DESC, g.id DESC`,
    [...statuses, ...(category ? [category] : [])],
  );
  return rows.map(fromRow);
}

/** Garments per category, counted by SQL. Every category is present. */
export async function countByCategory(db: SqlDb, statuses: readonly Status[]): Promise<Record<Category, number>> {
  const rows = await db.getAllAsync<{ category: SqlValue; count: number }>(
    `SELECT g.category, COUNT(*) AS count
     FROM garments g JOIN garment_photos p ON p.garment_id = g.id AND p.deleted_at IS NULL
     WHERE g.deleted_at IS NULL AND g.status IN (${statuses.map(() => '?').join(', ')})
     GROUP BY g.category`,
    [...statuses],
  );
  const counts = emptyCounts();
  // An unknown category counts as the one `toDetails` shows it as.
  for (const { category, count } of rows) counts[oneOf(CATEGORIES, category, FALLBACK_CATEGORY)] += Number(count);
  return counts;
}

/** The photo files of every saved garment, except those whose files are still on their way from the cloud. */
export async function selectPresentPhotoPaths(db: SqlDb): Promise<string[]> {
  const rows = await db.getAllAsync<Record<'cutout_path' | 'thumbnail_path' | 'original_path', SqlValue>>(
    `SELECT p.cutout_path, p.thumbnail_path, p.original_path
     FROM garments g JOIN garment_photos p ON p.garment_id = g.id AND p.deleted_at IS NULL
     WHERE g.deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM sync_state WHERE key = 'photo:' || p.id AND value = 'arriving')`,
    [],
  );
  return rows.flatMap((row) => [String(row.cutout_path), String(row.thumbnail_path), String(row.original_path)]);
}

export function emptyCounts(): Record<Category, number> {
  return Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
}
