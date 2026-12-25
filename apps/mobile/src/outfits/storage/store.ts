import { NEXT_VERSION } from '@oevfits/core/db/version';
import { clearWear, COMPLETE, selectDay, selectItems, selectOffered, setOutcome, type Outcome } from '@oevfits/core/outfits/storage/rows';
import type { DayOutfit, OutfitHistory, OutfitPlan } from '@oevfits/core/outfits/types';
import type { DayWeather } from '@oevfits/core/weather/types';

import { createChanges } from '@/db/changes';
import { getDb } from '@/db/db';
import { createId } from '@/db/id';


const { subscribe, notify } = createChanges();
/** Tells about changes to outfits and wears, not to garments: for those, subscribe to the wardrobe. */
export { subscribe as subscribeOutfits, notify as notifyOutfits };

/** In order. Leaves out rejected outfits, and those with a garment that has been deleted. */
export async function getDayOutfits(date: string): Promise<DayOutfit[]> {
  return selectDay(await getDb(), date);
}

/** Garment ids of everything that was offered on a day, also what is replaced by now. Oldest first. */
export async function getOffered(date: string): Promise<string[][]> {
  return selectOffered(await getDb(), date);
}

/**
 * Adds outfits to a day, after the ones that stay, and returns the whole day.
 * 'replace' first removes the outfits that nobody picked or rejected.
 */
export async function saveDayOutfits(
  date: string, plans: OutfitPlan[], mode: 'replace' | 'append',
): Promise<DayOutfit[]> {
  const db = await getDb();
  const now = Date.now();
  const day = await db.transaction(async (tx) => {
    if (mode === 'replace') {
      await tx.runAsync(
        `UPDATE outfits SET deleted_at = ${NEXT_VERSION}, updated_at = ${NEXT_VERSION}
         WHERE date = ? AND outcome = 'shown' AND deleted_at IS NULL`,
        [now, now, date],
      );
    }
    const last = await tx.getFirstAsync<{ position: number | null }>(
      'SELECT MAX(position) AS position FROM outfits WHERE date = ? AND deleted_at IS NULL',
      [date],
    );
    const first = (last?.position ?? -1) + 1;
    for (const [index, plan] of plans.entries()) {
      const id = createId(now);
      await tx.runAsync(
        `INSERT INTO outfits (id, created_at, updated_at, date, position, outcome, score, breakdown, rare)
         VALUES (?, ?, ?, ?, ?, 'shown', ?, ?, ?)`,
        [id, now, now, date, first + index, plan.score, JSON.stringify(plan.breakdown), Number(plan.rare)],
      );
      for (const { slot, garmentId } of plan.items) {
        await tx.runAsync('INSERT INTO outfit_items (outfit_id, slot, garment_id) VALUES (?, ?, ?)', [
          id, slot, garmentId,
        ]);
      }
    }
    return selectDay(tx, date);
  });
  notify();
  return day;
}

/**
 * Wears this outfit on its day, instead of any other. Choosing it again updates the weather.
 * Resolves to false when it is gone, was rejected, or has a garment that has been deleted.
 */
export async function chooseOutfit(id: string, weather: DayWeather | null): Promise<boolean> {
  const db = await getDb();
  const now = Date.now();
  const chosen = await db.transaction(async (tx) => {
    const outfit = await tx.getFirstAsync<{ date: string }>(
      `SELECT o.date FROM outfits o
       WHERE o.id = ? AND o.deleted_at IS NULL AND o.outcome <> 'rejected' AND ${COMPLETE}`,
      [id],
    );
    if (!outfit) return false;
    await clearWear(tx, outfit.date, now);
    await setOutcome(tx, id, 'chosen', now);
    await tx.runAsync(
      'INSERT INTO wears (id, created_at, updated_at, date, outfit_id, weather) VALUES (?, ?, ?, ?, ?, ?)',
      [createId(now), now, now, outfit.date, id, weather && JSON.stringify(weather)],
    );
    return true;
  });
  if (chosen) notify();
  return chosen;
}

/** Does nothing when nothing was chosen on that date. */
export async function undoChoice(date: string): Promise<void> {
  const db = await getDb();
  if (await db.transaction((tx) => clearWear(tx, date, Date.now()))) notify();
}

/** "Not for me". Also takes back the choice. Resolves to false when the outfit is gone. */
export async function rejectOutfit(id: string): Promise<boolean> {
  const db = await getDb();
  const now = Date.now();
  const rejected = await db.transaction(async (tx) => {
    const outfit = await tx.getFirstAsync<{ date: string; outcome: Outcome }>(
      'SELECT date, outcome FROM outfits WHERE id = ? AND deleted_at IS NULL',
      [id],
    );
    if (!outfit) return false;
    if (outfit.outcome === 'chosen') await clearWear(tx, outfit.date, now);
    await setOutcome(tx, id, 'rejected', now);
    return true;
  });
  if (rejected) notify();
  return rejected;
}

/** How many outfits "Not for me" still keeps away. One with a deleted garment could not come back anyway. */
export async function countRejected(): Promise<number> {
  const row = await (await getDb()).getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM outfits o WHERE o.outcome = 'rejected' AND o.deleted_at IS NULL AND ${COMPLETE}`,
    [],
  );
  return row?.count ?? 0;
}

/** Takes back every "Not for me", those of today included. */
export async function restoreRejected(): Promise<void> {
  const { changes } = await (await getDb()).runAsync(
    `UPDATE outfits SET outcome = 'shown', updated_at = ${NEXT_VERSION}
     WHERE outcome = 'rejected' AND deleted_at IS NULL`,
    [Date.now()],
  );
  if (changes > 0) notify();
}

function daysBefore(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - days);
  return day.toISOString().slice(0, 10);
}

/**
 * What was worn and passed over in the `days` before `beforeDate`, and everything ever rejected,
 * today included. Newest first.
 *
 * A worn outfit keeps its other garments when one is deleted, since those were still worn that day.
 * A passed or rejected one is dropped: without that garment it would block a different combination.
 */
export async function getHistory(beforeDate: string, days = 60): Promise<OutfitHistory> {
  const from = daysBefore(beforeDate, days);
  return (await getDb()).transaction(async (tx) => {
    const worn = await tx.getAllAsync<{ id: string; date: string }>(
      `SELECT outfit_id AS id, date FROM wears
       WHERE deleted_at IS NULL AND date >= ? AND date < ? ORDER BY date DESC`,
      [from, beforeDate],
    );
    const others = await tx.getAllAsync<{ id: string; date: string; outcome: Outcome }>(
      `SELECT o.id, o.date, o.outcome FROM outfits o
       WHERE o.deleted_at IS NULL AND ${COMPLETE}
         AND (o.outcome = 'rejected' OR (o.outcome = 'shown' AND o.date >= ? AND o.date < ?))
       ORDER BY o.date DESC, o.position`,
      [from, beforeDate],
    );
    const items = await selectItems(
      tx,
      `JOIN outfits o ON o.id = i.outfit_id JOIN garments g ON g.id = i.garment_id
       WHERE g.deleted_at IS NULL AND (o.date >= ? OR o.outcome = 'rejected')`,
      [from],
    );
    const entries = (rows: { id: string; date: string }[]) =>
      rows.flatMap(({ id, date }) => {
        const garmentIds = (items.get(id) ?? []).map((item) => item.garmentId);
        return garmentIds.length > 0 ? [{ date, garmentIds }] : [];
      });
    return {
      worn: entries(worn),
      passed: entries(others.filter((row) => row.outcome === 'shown')),
      rejected: entries(others.filter((row) => row.outcome === 'rejected')),
    };
  });
}
