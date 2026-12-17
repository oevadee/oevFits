import type { SqlDb, SqlValue } from '@/db/sql';
import { toWeather } from '@/outfits/storage/backup';
import { selectItems, toBreakdown } from '@/outfits/storage/rows';
import type { Fields } from '@/wardrobe/storage/validate';

import type { Rating, RatingInput, Score, WarmthFelt, WornDay } from '../types';

const WARMTHS: readonly WarmthFelt[] = ['cold', 'right', 'hot'];

const isScore = (value: unknown): value is Score =>
  Number.isSafeInteger(value) && (value as number) >= 1 && (value as number) <= 5;

/** Null when a score is missing or out of range, since a guess would teach the app nonsense. */
export function toRatingInput({ look, feel, comfort, warmth, note }: Fields): RatingInput | null {
  const felt = WARMTHS.find((known) => known === warmth);
  if (!isScore(look) || !isScore(feel) || !isScore(comfort) || !felt) return null;
  return { look, feel, comfort, warmth: felt, note: typeof note === 'string' ? note : '' };
}

/** A worn day, and whether all its garments still exist. */
export type StoredDay = WornDay & { complete: boolean };

type DayRow = {
  wearId: string;
  date: string;
  weather: string | null;
  outfitId: string;
  score: number;
  breakdown: string;
  rare: number;
  complete: number;
  ratingId: string | null;
  createdAt: number;
  updatedAt: number;
} & Record<'look' | 'feel' | 'comfort' | 'warmth' | 'note', SqlValue>;

function toRating(row: DayRow): Rating | null {
  const input = row.ratingId === null ? null : toRatingInput(row);
  return input && { ...input, id: String(row.ratingId), createdAt: row.createdAt, updatedAt: row.updatedAt };
}

/**
 * Worn days, newest first. `where` is about the wear `w` and its rating `r`.
 * Run it in a transaction, so that the days and their garments belong together.
 */
export async function selectDays(db: SqlDb, where: string, params: SqlValue[], limit = -1): Promise<StoredDay[]> {
  const rows = await db.getAllAsync<DayRow>(
    `SELECT w.id AS wearId, w.date, w.weather, o.id AS outfitId, o.score, o.breakdown, o.rare,
       NOT EXISTS (
         SELECT 1 FROM outfit_items x JOIN garments g ON g.id = x.garment_id
         WHERE x.outfit_id = o.id AND g.deleted_at IS NOT NULL) AS complete,
       r.id AS ratingId, r.created_at AS createdAt, r.updated_at AS updatedAt,
       r.look, r.feel, r.comfort, r.warmth, r.note
     FROM wears w JOIN outfits o ON o.id = w.outfit_id
       LEFT JOIN ratings r ON r.wear_id = w.id AND r.deleted_at IS NULL
     WHERE w.deleted_at IS NULL AND ${where} ORDER BY w.date DESC LIMIT ?`,
    [...params, limit],
  );
  const [newest, oldest] = [rows[0], rows.at(-1)];
  if (!newest || !oldest) return [];
  const items = await selectItems(
    db,
    `JOIN wears w ON w.outfit_id = i.outfit_id JOIN garments g ON g.id = i.garment_id
     WHERE g.deleted_at IS NULL AND w.deleted_at IS NULL AND w.date BETWEEN ? AND ?`,
    [oldest.date, newest.date],
  );
  return rows.map((row) => ({
    wearId: row.wearId,
    date: row.date,
    outfit: {
      id: row.outfitId,
      date: row.date,
      outcome: 'chosen',
      score: row.score,
      breakdown: toBreakdown(JSON.parse(row.breakdown)),
      rare: row.rare === 1,
      items: items.get(row.outfitId) ?? [],
    },
    weather: row.weather === null ? null : toWeather(JSON.parse(row.weather)),
    rating: toRating(row),
    complete: row.complete === 1,
  }));
}
