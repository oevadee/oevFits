import type { SqlDb } from '@oevfits/core/db/sql';
import { NEXT_VERSION } from '@oevfits/core/db/version';
import { COMPLETE, selectItems, toBreakdown, type Outcome } from '@oevfits/core/outfits/storage/rows';
import { OUTFIT_SLOTS, type DayOutfit } from '@oevfits/core/outfits/types';
import { insertDeletedGarment, type DeletedGarment } from '@oevfits/core/wardrobe/storage/rows';
import type { DayWeather } from '@oevfits/core/weather/types';

import { getDb } from '@/db/db';
import { isDate, isFields, isId, isTime, type Fields } from '@/wardrobe/storage/validate';


export { notifyOutfits } from './store';

export type StoredOutfit = DayOutfit & { createdAt: number; updatedAt: number; position: number };
export type StoredWear = {
  id: string;
  createdAt: number;
  updatedAt: number;
  date: string;
  outfitId: string;
  weather: DayWeather | null;
};

const OUTCOMES: readonly Outcome[] = ['shown', 'chosen', 'rejected'];

/** SQL condition: outfit `o` was worn. */
const WORN = 'EXISTS (SELECT 1 FROM wears v WHERE v.outfit_id = o.id AND v.deleted_at IS NULL)';

/**
 * For a backup. What was worn is always in it, with the garments of it that have been deleted.
 * An outfit that was only offered is left out when one of its garments is deleted.
 */
export async function listStoredOutfits(): Promise<{
  deletedGarments: DeletedGarment[];
  outfits: StoredOutfit[];
  wears: StoredWear[];
}> {
  return (await getDb()).transaction(async (tx) => {
    const outfits = await tx.getAllAsync<
      Omit<StoredOutfit, 'items' | 'breakdown' | 'rare'> & { breakdown: string; rare: number }
    >(
      `SELECT id, created_at AS createdAt, updated_at AS updatedAt, date, position, outcome, score,
         breakdown, rare
       FROM outfits o WHERE deleted_at IS NULL AND (${COMPLETE} OR ${WORN}) ORDER BY date, position`,
      [],
    );
    const items = await selectItems(tx, '', []);
    const wears = await tx.getAllAsync<Omit<StoredWear, 'weather'> & { weather: string | null }>(
      `SELECT w.id, w.created_at AS createdAt, w.updated_at AS updatedAt, w.date,
         w.outfit_id AS outfitId, w.weather
       FROM wears w JOIN outfits o ON o.id = w.outfit_id
       WHERE w.deleted_at IS NULL AND o.deleted_at IS NULL ORDER BY w.date`,
      [],
    );
    const deletedGarments = await tx.getAllAsync<DeletedGarment>(
      `SELECT g.id, g.created_at AS createdAt, g.updated_at AS updatedAt, g.deleted_at AS deletedAt,
         g.category, g.warmth
       FROM garments g WHERE g.deleted_at IS NOT NULL AND EXISTS (
         SELECT 1 FROM outfit_items i JOIN outfits o ON o.id = i.outfit_id
         WHERE i.garment_id = g.id AND o.deleted_at IS NULL AND ${WORN}) ORDER BY g.id`,
      [],
    );
    return {
      deletedGarments,
      outfits: outfits.map((row) => ({
        ...row,
        breakdown: toBreakdown(JSON.parse(row.breakdown)),
        rare: row.rare === 1,
        items: items.get(row.id) ?? [],
      })),
      wears: wears.map((row) => ({
        ...row,
        weather: row.weather === null ? null : (JSON.parse(row.weather) as DayWeather),
      })),
    };
  });
}

/** Reads an outfit from a backup. Null when it cannot be used. */
export function parseOutfit(value: Fields): StoredOutfit | null {
  const { id, createdAt, updatedAt, date, position, score, items } = value;
  const outcome = OUTCOMES.find((known) => known === value.outcome);
  if (!isId(id) || !isTime(createdAt) || !isTime(updatedAt) || !isDate(date) || !outcome) return null;
  if (!Array.isArray(items) || items.length === 0) return null;
  const parsed = OUTFIT_SLOTS.flatMap((slot) => {
    const garmentId: unknown = items.find((item) => isFields(item) && item.slot === slot)?.garmentId;
    return isId(garmentId) ? [{ slot, garmentId }] : [];
  });
  // Without one of its garments it would be a different outfit.
  if (parsed.length !== items.length) return null;
  return {
    id,
    createdAt,
    updatedAt,
    date,
    outcome,
    position: Number.isSafeInteger(position) ? (position as number) : 0,
    score: typeof score === 'number' && Number.isFinite(score) ? score : 0,
    breakdown: toBreakdown(value.breakdown),
    rare: value.rare === true,
    items: parsed,
  };
}

/** Null when it cannot be used. */
export function toWeather(value: unknown): DayWeather | null {
  if (!isFields(value) || !isDate(value.date)) return null;
  const { date, feelsDay, feelsHigh, feelsLow, rainChance, rainMm, fetchedAt, code } = value;
  const numbers = { feelsDay, feelsHigh, feelsLow, rainChance, rainMm, fetchedAt };
  if (!Object.values(numbers).every((number) => typeof number === 'number' && Number.isFinite(number))) {
    return null;
  }
  return {
    ...(numbers as Record<keyof typeof numbers, number>),
    date,
    wet: value.wet === true,
    code: Number.isSafeInteger(code) ? (code as number) : null,
    source: value.source === 'manual' ? 'manual' : 'forecast',
  };
}

/** Reads a wear from a backup. Null when it cannot be used. */
export function parseWear(value: Fields): StoredWear | null {
  const { id, createdAt, updatedAt, date, outfitId } = value;
  if (!isId(id) || !isTime(createdAt) || !isTime(updatedAt) || !isDate(date) || !isId(outfitId)) return null;
  return { id, createdAt, updatedAt, date, outfitId, weather: toWeather(value.weather) };
}

/** True when the phone has no such row, or an older one. Deleting a row counts as a change. */
export async function isNewer(
  db: SqlDb, table: 'outfits' | 'wears' | 'ratings', { id, updatedAt }: { id: string; updatedAt: number },
): Promise<boolean> {
  const row = await db.getFirstAsync<{ at: number }>(
    `SELECT MAX(updated_at, COALESCE(deleted_at, 0)) AS at FROM ${table} WHERE id = ?`,
    [id],
  );
  return !row || updatedAt > row.at;
}

async function isDateTaken(db: SqlDb, wear: StoredWear): Promise<boolean> {
  return (
    (await db.getFirstAsync(
      'SELECT id FROM wears WHERE date = ? AND id <> ? AND deleted_at IS NULL',
      [wear.date, wear.id],
    )) !== null
  );
}

/** Whether a restore would bring this wear back. */
export async function wearNeedsRestore(wear: StoredWear): Promise<boolean> {
  const db = await getDb();
  return (await isNewer(db, 'wears', wear)) && !(await isDateTaken(db, wear));
}

type Deleted = ReadonlyMap<string, DeletedGarment>;

/**
 * The garments of an outfit that the phone does not know. Null when one of them cannot be added:
 * deleted ones only come along for the sake of a day on which they were worn.
 */
async function findUnknown(
  db: SqlDb, { items }: StoredOutfit, wear: StoredWear | null, deleted: Deleted, arriving?: ReadonlySet<string>,
): Promise<DeletedGarment[] | null> {
  const unknown: DeletedGarment[] = [];
  for (const { garmentId } of items) {
    if (arriving?.has(garmentId)) continue;
    if (await db.getFirstAsync('SELECT id FROM garments WHERE id = ?', [garmentId])) continue;
    const garment = deleted.get(garmentId);
    if (!garment) return null;
    unknown.push(garment);
  }
  if (unknown.length === 0) return unknown;
  return wear && (await isNewer(db, 'wears', wear)) && !(await isDateTaken(db, wear)) ? unknown : null;
}

/**
 * Whether restoring this outfit, with what was worn, would change anything. `arriving` are the
 * garments that the same restore adds first.
 */
export async function outfitNeedsRestore(
  outfit: StoredOutfit, wear: StoredWear | null, deleted: Deleted, arriving: ReadonlySet<string>,
): Promise<boolean> {
  if (!(await findUnknown(await getDb(), outfit, wear, deleted, arriving))) return false;
  if (await isNewer(await getDb(), 'outfits', outfit)) return true;
  return wear !== null && (await wearNeedsRestore(wear));
}

/**
 * Adds an outfit, or updates an older one, together with the day it was worn. What the phone already
 * says was worn on that date stays. Returns false when nothing changed or a garment is missing.
 * Garments of a worn outfit that were `deleted` before the backup are added as deleted.
 */
export async function restoreOutfit(
  outfit: StoredOutfit, wear: StoredWear | null, deleted: Deleted,
): Promise<boolean> {
  return (await getDb()).transaction(async (tx) => {
    const unknown = await findUnknown(tx, outfit, wear, deleted);
    if (!unknown) return false;
    for (const garment of unknown) await insertDeletedGarment(tx, garment);
    let changed = false;
    if (await isNewer(tx, 'outfits', outfit)) {
      changed = true;
      await tx.runAsync(
        `INSERT INTO outfits (id, created_at, updated_at, date, position, outcome, score, breakdown, rare)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
           updated_at = excluded.updated_at, outcome = excluded.outcome, deleted_at = NULL`,
        [
          outfit.id, outfit.createdAt, outfit.updatedAt, outfit.date, outfit.position, outfit.outcome,
          outfit.score, JSON.stringify(outfit.breakdown), Number(outfit.rare),
        ],
      );
      for (const { slot, garmentId } of outfit.items) {
        // The clothes of an outfit never change, so existing ones stay.
        await tx.runAsync('INSERT OR IGNORE INTO outfit_items (outfit_id, slot, garment_id) VALUES (?, ?, ?)', [
          outfit.id, slot, garmentId,
        ]);
      }
    }
    if (wear && (await isNewer(tx, 'wears', wear)) && !(await isDateTaken(tx, wear))) {
      changed = true;
      await tx.runAsync(
        `INSERT INTO wears (id, created_at, updated_at, date, outfit_id, weather) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
           updated_at = excluded.updated_at, weather = excluded.weather, deleted_at = NULL`,
        [
          wear.id, wear.createdAt, wear.updatedAt, wear.date, outfit.id,
          wear.weather && JSON.stringify(wear.weather),
        ],
      );
    }
    if (changed) {
      // The wears decide what was chosen, also when they and the outfit come from different sides.
      // A new version, or the cloud would not take it.
      const isWorn = 'EXISTS (SELECT 1 FROM wears WHERE outfit_id = outfits.id AND deleted_at IS NULL)';
      await tx.runAsync(
        `UPDATE outfits SET outcome = CASE WHEN ${isWorn} THEN 'chosen' ELSE 'shown' END, updated_at = ${NEXT_VERSION}
         WHERE id = ? AND (outcome <> 'chosen') = ${isWorn}`,
        [0, outfit.id],
      );
    }
    return changed;
  });
}
