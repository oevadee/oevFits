import type { SqlDb, SqlValue } from '@/db/sql';

import {
  CATEGORIES, PATTERNS, SEASONS, STATUSES,
  type Category, type Garment, type GarmentColor, type GarmentDetails, type GarmentPhoto,
  type Level, type Status,
} from '../types';

const DETAIL_COLUMNS = {
  name: 'name',
  category: 'category',
  seasons: 'seasons',
  warmth: 'warmth',
  formality: 'formality',
  pattern: 'pattern',
  colors: 'colors',
  rainOk: 'rain_ok',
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

function toLevel(value: SqlValue): Level {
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

/** Replaces anything unusable by a safe value, so that one bad row cannot break the list. */
export function fromRow(row: GarmentRow): Garment {
  const seasons = toList(row.seasons);
  return {
    id: String(row.id),
    createdAt: Number(row.created_at) || 0,
    updatedAt: Number(row.updated_at) || 0,
    name: String(row.name ?? ''),
    category: oneOf(CATEGORIES, row.category, FALLBACK_CATEGORY),
    seasons: SEASONS.filter((season) => seasons.includes(season)),
    warmth: toLevel(row.warmth),
    formality: toLevel(row.formality),
    pattern: oneOf(PATTERNS, row.pattern, 'other'),
    colors: toList(row.colors).filter(isColor).map(({ hex, share }) => ({ hex, share })),
    rainOk: row.rain_ok === 1,
    status: oneOf(STATUSES, row.status, 'available'),
    note: String(row.note ?? ''),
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
    `UPDATE garments SET ${['updated_at', ...values.map((v) => v.column)].map((c) => `${c} = ?`).join(', ')}
     WHERE id = ? AND deleted_at IS NULL`,
    [now, ...values.map((v) => v.value), id],
  );
  return changes > 0;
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
  await db.runAsync('UPDATE garment_photos SET deleted_at = ?, updated_at = ? WHERE id = ?', [
    now, now, row.id,
  ]);
  return row.id;
}

/** Returns false when there is no such garment. */
export async function softDeleteGarment(db: SqlDb, id: string, now: number): Promise<boolean> {
  const { changes } = await db.runAsync(
    'UPDATE garments SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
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

export async function countByCategory(db: SqlDb): Promise<Record<Category, number>> {
  const rows = await db.getAllAsync<{ category: string; count: number }>(
    `SELECT category, COUNT(*) AS count FROM garments
     WHERE deleted_at IS NULL AND status <> 'archived' GROUP BY category`,
    [],
  );
  const counts = emptyCounts();
  for (const { category, count } of rows) counts[oneOf(CATEGORIES, category, FALLBACK_CATEGORY)] += count;
  return counts;
}

export function emptyCounts(): Record<Category, number> {
  return Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
}
