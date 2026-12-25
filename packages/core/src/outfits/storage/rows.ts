import type { SqlDb } from '../../db/sql';
import { NEXT_VERSION } from '../../db/version';

import { OUTFIT_SLOTS, type DayOutfit, type OutfitItem, type ScoreBreakdown } from '../types';

export type Outcome = DayOutfit['outcome'];

type OutfitRow = {
  id: string;
  date: string;
  outcome: Outcome;
  score: number;
  breakdown: string;
  rare: number;
};
type ItemRow = { outfit_id: string; slot: string; garment_id: string };

/** SQL condition: every garment of outfit `o` still exists. */
export const COMPLETE = `NOT EXISTS (
  SELECT 1 FROM outfit_items x JOIN garments g ON g.id = x.garment_id
  WHERE x.outfit_id = o.id AND g.deleted_at IS NOT NULL)`;

/** Missing or damaged parts count as 0, so that one bad row cannot break the day. */
export function toBreakdown(value: unknown): ScoreBreakdown {
  const part = (key: keyof ScoreBreakdown) => {
    const number = (value as Partial<Record<string, unknown>> | null | undefined)?.[key];
    return typeof number === 'number' && Number.isFinite(number) ? number : 0;
  };
  return {
    warmth: part('warmth'),
    taste: part('taste'),
    colour: part('colour'),
    freshness: part('freshness'),
    pattern: part('pattern'),
  };
}

const SLOT_RANK = new Map<string, number>(OUTFIT_SLOTS.map((slot, index) => [slot, index]));
const isSlot = (slot: string): slot is OutfitItem['slot'] => SLOT_RANK.has(slot);
const bySlot = (a: OutfitItem, b: OutfitItem) => SLOT_RANK.get(a.slot)! - SLOT_RANK.get(b.slot)!;

/** Items per outfit, in the order of OUTFIT_SLOTS. `from` follows `FROM outfit_items i`. */
export async function selectItems(
  db: SqlDb, from: string, params: string[],
): Promise<Map<string, OutfitItem[]>> {
  const rows = await db.getAllAsync<ItemRow>(
    `SELECT i.outfit_id, i.slot, i.garment_id FROM outfit_items i ${from}`,
    params,
  );
  const items = new Map<string, OutfitItem[]>();
  for (const { outfit_id, slot, garment_id } of rows) {
    // A slot this version does not know, from a newer one, is left out.
    if (!isSlot(slot)) continue;
    const item = { slot, garmentId: garment_id };
    const list = items.get(outfit_id);
    if (list) list.push(item);
    else items.set(outfit_id, [item]);
  }
  for (const list of items.values()) list.sort(bySlot);
  return items;
}

export async function selectDay(db: SqlDb, date: string): Promise<DayOutfit[]> {
  const rows = await db.getAllAsync<OutfitRow>(
    `SELECT o.id, o.date, o.outcome, o.score, o.breakdown, o.rare FROM outfits o
     WHERE o.date = ? AND o.deleted_at IS NULL AND o.outcome <> 'rejected' AND ${COMPLETE}
     ORDER BY o.position, o.created_at, o.id`,
    [date],
  );
  const items = await selectItems(db, 'JOIN outfits o ON o.id = i.outfit_id WHERE o.date = ?', [date]);
  return rows.map((row) => ({
    id: row.id,
    date: row.date,
    outcome: row.outcome,
    score: row.score,
    breakdown: toBreakdown(JSON.parse(row.breakdown)),
    rare: row.rare === 1,
    items: items.get(row.id) ?? [],
  }));
}

/** What was offered on a day, oldest first, with what "Show others" has replaced since. Not what was rejected. */
export async function selectOffered(db: SqlDb, date: string): Promise<string[][]> {
  const rows = await db.getAllAsync<{ id: string }>(
    `SELECT o.id FROM outfits o WHERE o.date = ? AND o.outcome <> 'rejected' AND ${COMPLETE}
     ORDER BY o.created_at, o.rowid`,
    [date],
  );
  const items = await selectItems(db, 'JOIN outfits o ON o.id = i.outfit_id WHERE o.date = ?', [date]);
  return rows.map(({ id }) => (items.get(id) ?? []).map(({ garmentId }) => garmentId));
}

export async function setOutcome(
  db: SqlDb, id: string, outcome: Outcome, now: number,
): Promise<void> {
  await db.runAsync(`UPDATE outfits SET outcome = ?, updated_at = ${NEXT_VERSION} WHERE id = ?`, [outcome, now, id]);
}

/** Takes back what was worn on a date. The outfit counts as offered again. */
export async function clearWear(db: SqlDb, date: string, now: number): Promise<boolean> {
  const wear = await db.getFirstAsync<{ id: string; outfit_id: string }>(
    'SELECT id, outfit_id FROM wears WHERE date = ? AND deleted_at IS NULL',
    [date],
  );
  if (!wear) return false;
  await db.runAsync(
    `UPDATE wears SET deleted_at = ${NEXT_VERSION}, updated_at = ${NEXT_VERSION} WHERE id = ?`,
    [now, now, wear.id],
  );
  await setOutcome(db, wear.outfit_id, 'shown', now);
  return true;
}
