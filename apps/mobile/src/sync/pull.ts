import type { SqlDb } from '@oevfits/core/db/sql';
import { selectItems } from '@oevfits/core/outfits/storage/rows';

import { listPhotoMarks, markPhoto } from '@/wardrobe/storage/marks';

import { isOnPhone, photoPaths } from './photoFiles';
import { BASE_COLUMNS, COLUMNS, fromCloud, isSame, toCloud, versionOf, type Entry, type LocalRow } from './rows';
import type { Run } from './run';
import { getState, setState } from './state';
import { SYNC_KINDS, type SyncKind } from './types';

const PAGE = 100;
const DAY = 24 * 60 * 60 * 1000;
const CHECK_EVERY = 7 * DAY;

/**
 * SQL for the time of a change that follows from the data alone. It is just newer than the row, and
 * not the current time, so that two phones that come to the same conclusion write the same version.
 */
export const BUMP = 'MAX(updated_at, COALESCE(deleted_at, 0)) + 1';

async function readEntry(tx: SqlDb, kind: SyncKind, id: string): Promise<Entry | null> {
  const row = await tx.getFirstAsync<LocalRow>(`SELECT * FROM ${kind} WHERE id = ?`, [id]);
  if (!row) return null;
  const items = kind === 'outfits' ? await selectItems(tx, 'WHERE i.outfit_id = ?', [id]) : null;
  return { row, items: items?.get(id) ?? [] };
}

const marks = (values: readonly unknown[]) => values.map(() => '?').join(', ');

/** Whether everything that the row refers to is on the phone. */
async function hasReferences(tx: SqlDb, kind: SyncKind, { row, items }: Entry): Promise<boolean> {
  const allExist = async (table: SyncKind, ids: string[]) => {
    if (ids.length === 0) return true;
    const found = await tx.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) AS count FROM ${table} WHERE id IN (${marks(ids)})`,
      ids,
    );
    return found?.count === ids.length;
  };
  if (kind === 'garment_photos') return allExist('garments', [String(row.garment_id)]);
  if (kind === 'wears') return allExist('outfits', [String(row.outfit_id)]);
  if (kind === 'ratings') return allExist('wears', [String(row.wear_id)]);
  return allExist('garments', [...new Set(items.map(({ garmentId }) => garmentId))]);
}

/** Of these, only one live row may have the same value. */
const ONE_PER: Partial<Record<SyncKind, string>> = { garment_photos: 'garment_id', wears: 'date', ratings: 'wear_id' };

/** A live photo of which nothing to look at is left, and nothing is arriving. */
async function isLost(tx: SqlDb, photo: LocalRow): Promise<boolean> {
  if ((await listPhotoMarks(tx)).get(photo.id) === 'arriving') return false;
  return !photoPaths(photo).slice(0, 2).some(isOnPhone);
}

/**
 * Makes room for a live row where only one may be. The newer one stays; the id settles a tie, so that
 * every phone decides alike. Returns false when the row on the phone stays.
 */
async function winsPlace(tx: SqlDb, kind: SyncKind, row: LocalRow): Promise<boolean> {
  const column = ONE_PER[kind];
  if (!column || row.deleted_at !== null) return true;
  const rival = await tx.getFirstAsync<LocalRow>(
    `SELECT * FROM ${kind} WHERE ${column} = ? AND id <> ? AND deleted_at IS NULL`,
    [row[column] ?? null, row.id],
  );
  if (!rival) return true;
  const difference = versionOf(row) - versionOf(rival);
  const wins =
    difference > 0 || (difference === 0 && row.id > rival.id) ||
    (kind === 'garment_photos' && (await isLost(tx, rival)));
  if (wins) await tx.runAsync(`UPDATE ${kind} SET deleted_at = ${BUMP}, updated_at = ${BUMP} WHERE id = ?`, [rival.id]);
  return wins;
}

async function writeEntry(tx: SqlDb, kind: SyncKind, { row, items }: Entry): Promise<void> {
  const columns = [...BASE_COLUMNS, ...COLUMNS[kind]];
  await tx.runAsync(
    `INSERT INTO ${kind} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})
     ON CONFLICT (id) DO UPDATE SET ${columns.slice(1).map((c) => `${c} = excluded.${c}`).join(', ')}`,
    columns.map((column) => row[column] ?? null),
  );
  if (items.length === 0) return;
  await tx.runAsync(
    `INSERT OR IGNORE INTO outfit_items (outfit_id, slot, garment_id) VALUES ${items.map(() => '(?, ?, ?)').join(', ')}`,
    items.flatMap(({ slot, garmentId }) => [row.id, slot, garmentId]),
  );
}

const queue = (tx: SqlDb, kind: SyncKind, id: string) =>
  tx.runAsync('INSERT OR IGNORE INTO outbox (kind, row_id) VALUES (?, ?)', [kind, id]);

const parkedKey = (kind: SyncKind, id: string) => `parked:${kind}:${id}`;

/**
 * A row that was set aside, checked again like one from the cloud. Null when it cannot be used: a
 * damaged one would otherwise stop every run from here on.
 */
function readParked(kind: SyncKind, value: string): Entry | null {
  try {
    const parked = JSON.parse(value) as Entry;
    return fromCloud(kind, toCloud(kind, { row: parked.row, items: Array.isArray(parked.items) ? parked.items : [] }));
  } catch {
    return null;
  }
}

/**
 * Brings one row of the cloud to the phone, unless the phone knows better. Returns true when the
 * phone changed. A row that refers to something unknown is set aside for `applyParked`.
 */
async function applyEntry(tx: SqlDb, kind: SyncKind, entry: Entry): Promise<boolean> {
  const { row } = entry;
  const local = await readEntry(tx, kind, row.id);
  if (local) {
    const difference = versionOf(row) - versionOf(local.row);
    if (difference < 0) {
      // Usually it is waiting already. If not, the cloud has lost it.
      await queue(tx, kind, row.id);
      return false;
    }
    if (difference === 0) {
      // The phone's own stays, as a newer version, or two phones would differ forever.
      if (!isSame(kind, local, entry)) await tx.runAsync(`UPDATE ${kind} SET updated_at = ${BUMP} WHERE id = ?`, [row.id]);
      return false;
    }
  }
  if (!(await hasReferences(tx, kind, entry))) {
    await tx.runAsync('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)', [
      parkedKey(kind, row.id), JSON.stringify(entry),
    ]);
    return false;
  }
  const isWinner = await winsPlace(tx, kind, row);
  const next = versionOf(row) + 1;
  await writeEntry(tx, kind, isWinner ? entry : { ...entry, row: { ...row, deleted_at: next, updated_at: next } });
  // The trigger has just queued the row. If an older change was waiting, it has lost to this one.
  if (isWinner) await tx.runAsync('DELETE FROM outbox WHERE kind = ? AND row_id = ?', [kind, row.id]);
  if (kind === 'garment_photos') {
    const isArriving = isWinner && row.deleted_at === null && !photoPaths(row).every(isOnPhone);
    await markPhoto(tx, row.id, isArriving ? 'arriving' : null);
  }
  return true;
}

/** Tries the rows again that came before what they refer to. */
async function applyParked(run: Run): Promise<void> {
  for (const kind of SYNC_KINDS) {
    const rows = await run.db.getAllAsync<{ key: string; value: string }>(
      'SELECT key, value FROM sync_state WHERE key LIKE ?',
      [parkedKey(kind, '%')],
    );
    let unreadable = 0;
    for (const { key, value } of rows) {
      const entry = readParked(kind, value);
      if (!entry) unreadable += 1;
      const changed = await run.db.transaction(async (tx) => {
        await tx.runAsync('DELETE FROM sync_state WHERE key = ?', [key]);
        // Sets it aside again when something is still missing.
        const applied = entry !== null && (await applyEntry(tx, kind, entry));
        if (applied) await setState(tx, 'unsettled', '1');
        return applied;
      });
      if (changed) run.changed.add(kind);
    }
    if (unreadable > 0) console.warn(`Sync: dropped ${unreadable} unreadable parked rows of ${kind}`);
  }
}

/** `seen` collects the ids when everything is read again from the start. */
async function pullKind(run: Run, kind: SyncKind, seen: Set<string> | null): Promise<void> {
  const stored = Number((await getState(run.db, `rev:${kind}`)) ?? 0);
  let rev = seen ? 0 : stored;
  for (;;) {
    run.checkpoint();
    const page = await run.cloud.fetchAfter(kind, rev, PAGE);
    const last = page.at(-1);
    if (!last) return;
    rev = last.rev;
    let unreadable = 0;
    const changed = await run.db.transaction(async (tx) => {
      let changes = 0;
      for (const value of page) {
        seen?.add(String(value.id));
        const entry = fromCloud(kind, value);
        if (!entry) unreadable += 1;
        else if (await applyEntry(tx, kind, entry)) changes += 1;
      }
      if (changes > 0) await setState(tx, 'unsettled', '1');
      await setState(tx, `rev:${kind}`, String(Math.max(rev, stored)));
      return changes > 0;
    });
    if (unreadable > 0) console.warn(`Sync: skipped ${unreadable} unreadable rows of ${kind}`);
    if (changed) {
      run.changed.add(kind);
      run.notify();
    }
    if (page.length < PAGE) return;
  }
}

/**
 * Draws the conclusions that one phone alone would have drawn: the wears decide which outfits were
 * chosen, also when they come from different phones, and a deleted garment has no live photo.
 */
async function settle(run: Run): Promise<void> {
  if ((await getState(run.db, 'unsettled')) === null) return;
  const parked = await run.db.getFirstAsync("SELECT key FROM sync_state WHERE key LIKE 'parked:wears:%'", []);
  const worn = 'id IN (SELECT outfit_id FROM wears WHERE deleted_at IS NULL)';
  const changes = await run.db.transaction(async (tx) => {
    let total = 0;
    const change = async (sql: string) => void (total += (await tx.runAsync(sql, [])).changes);
    await change(`UPDATE garment_photos SET deleted_at = ${BUMP}, updated_at = ${BUMP}
      WHERE deleted_at IS NULL AND garment_id IN (SELECT id FROM garments WHERE deleted_at IS NOT NULL)`);
    await change(`UPDATE outfits SET outcome = 'chosen', deleted_at = NULL, updated_at = ${BUMP}
      WHERE (outcome <> 'chosen' OR deleted_at IS NOT NULL) AND ${worn}`);
    if (!parked) {
      await change(`UPDATE outfits SET outcome = 'shown', updated_at = ${BUMP}
        WHERE outcome = 'chosen' AND deleted_at IS NULL AND NOT ${worn}`);
    }
    await setState(tx, 'unsettled', null);
    return total;
  });
  if (changes > 0) run.changed.add('garment_photos').add('outfits');
}

/**
 * Reads what is new in the cloud. Once a week everything is read again: a row that another phone was
 * saving at the same moment can be skipped by its rev, and the cloud may have lost rows.
 */
export async function pull(run: Run): Promise<void> {
  const now = Date.now();
  const checkedAt = await getState(run.db, 'checked_at');
  const isCheck = checkedAt === null || Math.abs(now - Number(checkedAt)) > CHECK_EVERY;
  const seen = new Map<SyncKind, Set<string>>();
  for (const kind of SYNC_KINDS) {
    // The very first time may be interrupted often. Then it goes on where it stopped.
    const isResumed = checkedAt === null && (await getState(run.db, `rev:${kind}`)) !== null;
    const ids = isCheck && !isResumed ? new Set<string>() : null;
    await pullKind(run, kind, ids);
    if (ids) seen.set(kind, ids);
  }
  await applyParked(run);
  await settle(run);
  if (isCheck) {
    await run.db.transaction(async (tx) => {
      for (const [kind, ids] of seen) {
        const rows = await tx.getAllAsync<{ id: string }>(`SELECT id FROM ${kind}`, []);
        for (const { id } of rows) if (!ids.has(id)) await queue(tx, kind, id);
      }
      // Files that another phone could not send before may be there now.
      await tx.runAsync("DELETE FROM sync_state WHERE key LIKE 'photo:%' AND value = 'gone'", []);
      await setState(tx, 'checked_at', String(now));
    });
  }
  run.notify();
}
