import { File, Paths } from 'expo-file-system';

import type { SqlDb, SqlValue } from '@/db/sql';
import { selectItems } from '@/outfits/storage/rows';

import { CloudError } from './cloud';
import { STAND_IN } from './photos';
import { toCloud, type Entry, type LocalRow } from './rows';
import type { Run } from './run';
import { SYNC_KINDS, type SyncKind } from './types';

const BATCH = 100;
/** Live photos per round. Small, so that other changes need not wait for hundreds of photos. */
const PHOTOS = 5;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** `version` is the one of the outbox: it grows when the row changes again. */
type Queued = Entry & { version: number };

const marks = (values: readonly unknown[]) => values.map(() => '?').join(', ');

/** The ids of changes that may be sent now. Deleted rows first, as they make room for what follows. */
async function selectDue(db: SqlDb, kind: SyncKind, live: boolean, limit: number): Promise<string[]> {
  const now = Date.now();
  const rows = await db.getAllAsync<{ id: string }>(
    // A time too far ahead comes from a clock that has been corrected since.
    `SELECT o.row_id AS id FROM outbox o JOIN ${kind} t ON t.id = o.row_id
     WHERE o.kind = ? AND (o.next_at <= ? OR o.next_at > ?) AND (t.deleted_at IS NULL) = ?
     ORDER BY o.rowid LIMIT ?`,
    [kind, now, now + 2 * DAY, Number(live), limit],
  );
  return rows.map(({ id }) => id);
}

/** The rows as they are at this moment, deleted ones first. */
async function readQueued({ db }: Run, kind: SyncKind, ids: string[]): Promise<Queued[]> {
  if (ids.length === 0) return [];
  return db.transaction(async (tx) => {
    const rows = await tx.getAllAsync<LocalRow & { outbox_version: number }>(
      `SELECT t.*, o.version AS outbox_version FROM ${kind} t JOIN outbox o ON o.kind = ? AND o.row_id = t.id
       WHERE t.id IN (${marks(ids)}) ORDER BY t.deleted_at IS NULL, o.rowid`,
      [kind, ...ids],
    );
    const items = kind === 'outfits' ? await selectItems(tx, `WHERE i.outfit_id IN (${marks(ids)})`, ids) : null;
    return rows.map(({ outbox_version: version, ...row }) => ({
      row: row as LocalRow, items: items?.get(String(row.id)) ?? [], version,
    }));
  });
}

/** Takes rows off the queue, except those that changed while they were on their way. */
async function finish({ db }: Run, kind: SyncKind, sent: Queued[]): Promise<void> {
  if (sent.length === 0) return;
  await db.transaction(async (tx) => {
    for (const { row, version } of sent) {
      await tx.runAsync('DELETE FROM outbox WHERE kind = ? AND row_id = ? AND version = ?', [kind, row.id, version]);
    }
  });
}

/** Leaves a row in the queue that the cloud will not take, and tries it less and less often. */
async function refuse({ db }: Run, kind: SyncKind, { row, version }: Queued, error: CloudError): Promise<void> {
  console.warn(`Sync: the cloud refused a row of ${kind}. ${error.message}`);
  const params: SqlValue[] = [kind, row.id, version];
  const entry = await db.getFirstAsync<{ attempts: number }>(
    'SELECT attempts FROM outbox WHERE kind = ? AND row_id = ? AND version = ?',
    params,
  );
  if (!entry) return;
  const wait = Math.min(MINUTE * 2 ** entry.attempts, DAY) * (0.5 + Math.random() / 2);
  await db.runAsync(
    'UPDATE outbox SET attempts = attempts + 1, next_at = ? WHERE kind = ? AND row_id = ? AND version = ?',
    [Date.now() + Math.round(wait), ...params],
  );
}

/** Runs a task for a row. Resolves to false when the cloud refuses the row for good. */
async function tryRow(run: Run, kind: SyncKind, queued: Queued, task: () => Promise<void>): Promise<boolean> {
  try {
    await task();
    return true;
  } catch (error) {
    if (!(error instanceof CloudError) || error.failure !== 'refused') throw error;
    await refuse(run, kind, queued, error);
    return false;
  }
}

/** Sends rows, and returns those that the cloud took. One bad row must not stop the others. */
async function send(run: Run, kind: SyncKind, batch: Queued[]): Promise<Queued[]> {
  if (batch.length === 0) return [];
  run.checkpoint();
  const rows = batch.map((queued) => toCloud(kind, queued));
  try {
    await run.cloud.upsert(kind, rows);
    return batch;
  } catch (error) {
    if (!(error instanceof CloudError) || error.failure !== 'refused') throw error;
  }
  const sent: Queued[] = [];
  for (const [index, queued] of batch.entries()) {
    run.checkpoint();
    const row = rows[index];
    if (row && (await tryRow(run, kind, queued, () => run.cloud.upsert(kind, [row])))) sent.push(queued);
  }
  return sent;
}

const photoFiles = (row: LocalRow) => [row.cutout_path, row.thumbnail_path, row.original_path].map(String);

/** A file that is gone is skipped, or its row would wait forever. */
async function uploadFiles(run: Run, row: LocalRow): Promise<void> {
  for (const path of photoFiles(row)) {
    run.checkpoint();
    const file = new File(Paths.document, path);
    if (!file.exists) continue;
    try {
      await run.cloud.upload(run.user.id, path, file);
    } catch (error) {
      // Deleted in the app during the upload.
      if (file.exists) throw error;
    }
  }
}

/**
 * Without the photos that another one replaces, as long as that one cannot go along: it was refused,
 * there is no room, or it waits for the next round. Until then the cloud keeps the old photo.
 */
async function withoutReplaced(run: Run, queued: Queued[]): Promise<Queued[]> {
  const going = new Set(queued.filter(({ row }) => row.deleted_at === null).map(({ row }) => row.id));
  const waiting = await run.db.getAllAsync<{ id: string; garment: string }>(
    `SELECT p.id, p.garment_id AS garment FROM garment_photos p
     JOIN outbox o ON o.kind = 'garment_photos' AND o.row_id = p.id WHERE p.deleted_at IS NULL`,
    [],
  );
  const held = new Set(waiting.filter(({ id }) => !going.has(id)).map(({ garment }) => garment));
  return queued.filter(({ row }) => row.deleted_at === null || !held.has(String(row.garment_id)));
}

/** Files first, so that a photo in the cloud is complete. Returns true when there may be more to send. */
async function pushPhotos(run: Run): Promise<boolean> {
  const kind = 'garment_photos';
  await run.db.runAsync('DELETE FROM outbox WHERE kind = ? AND row_id LIKE ?', [kind, `${STAND_IN}%`]);
  const deleted = await selectDue(run.db, kind, false, BATCH);
  const live = run.isFull ? [] : await selectDue(run.db, kind, true, PHOTOS);
  const ready: string[] = [];
  for (const queued of await readQueued(run, kind, live)) {
    try {
      if (await tryRow(run, kind, queued, () => uploadFiles(run, queued.row))) ready.push(queued.row.id);
    } catch (error) {
      if (!(error instanceof CloudError) || error.failure !== 'full') throw error;
      run.isFull = true;
      break;
    }
  }
  // Read again: a photo may have been replaced meanwhile. The old one and the new one travel together,
  // so that the garment is never without a photo in the cloud.
  const sent = await send(run, kind, await withoutReplaced(run, await readQueued(run, kind, [...deleted, ...ready])));
  const gone = sent.filter(({ row }) => row.deleted_at !== null);
  if (gone.length > 0) {
    run.checkpoint();
    try {
      await run.cloud.remove(run.user.id, gone.flatMap(({ row }) => photoFiles(row)));
    } catch (error) {
      if (!(error instanceof CloudError) || error.failure !== 'refused') throw error;
      // Files that stay in the cloud take some room, and nothing else.
      console.warn(`Sync: could not delete photos. ${error.message}`);
    }
  }
  await finish(run, kind, sent);
  return (deleted.length === BATCH && sent.length > 0) || (!run.isFull && live.length === PHOTOS);
}

async function pushRows(run: Run, kind: SyncKind): Promise<void> {
  for (const live of [false, true]) {
    let ids: string[];
    do {
      ids = await selectDue(run.db, kind, live, BATCH);
      await finish(run, kind, await send(run, kind, await readQueued(run, kind, ids)));
    } while (ids.length === BATCH);
  }
}

/** Sends what is waiting. Returns true when there are more photos, for another round. */
export async function push(run: Run): Promise<boolean> {
  let hasMore = false;
  for (const kind of SYNC_KINDS) {
    if (kind === 'garment_photos') hasMore = await pushPhotos(run);
    else await pushRows(run, kind);
    await run.report();
  }
  return hasMore;
}
