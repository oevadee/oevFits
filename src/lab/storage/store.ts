import { Paths } from 'expo-file-system';

import type { LabItem, NewLabItem, SurvivalReport } from '../types';
import { getDb } from './db';
import { countMissingFiles, discardCacheFiles, removeFiles, storeFiles } from './files';
import { createId } from './id';
import {
  deleteItem,
  insertItem,
  selectItem,
  selectItems,
  updateItem,
  type LabItemPatch,
} from './items';
import { readLaunches, writeLaunch } from './launches';

const listeners = new Set<() => void>();

/** Calls `listener` after every change. Returns the unsubscribe function. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch (error) {
      // The change is already saved, so a broken listener must not make it look failed.
      console.error(error);
    }
  }
}

/** Moves the cache files into permanent storage, then saves the item. */
export async function addLabItem(input: NewLabItem): Promise<LabItem> {
  const { cutoutUri, thumbnailUri, originalUri, ...fields } = input;
  const createdAt = Date.now();
  const id = createId(createdAt);
  const item: LabItem = { ...fields, id, createdAt, ...(await storeFiles(id, input)) };
  try {
    await insertItem(await getDb(), item);
  } catch (error) {
    removeFiles(id);
    throw error;
  }
  // Only now, so a failed save can be retried with the same cache files.
  discardCacheFiles(input);
  notify();
  return item;
}

/** Resolves to false when the item no longer exists. */
export async function updateLabItem(id: string, patch: LabItemPatch): Promise<boolean> {
  const updated = await updateItem(await getDb(), id, patch);
  if (updated) notify();
  return updated;
}

/** Does nothing when the item is already gone. */
export async function deleteLabItem(id: string): Promise<void> {
  if (!(await deleteItem(await getDb(), id))) return;
  removeFiles(id);
  notify();
}

/** Newest first. */
export async function listLabItems(): Promise<LabItem[]> {
  return selectItems(await getDb());
}

export async function getLabItem(id: string): Promise<LabItem | null> {
  return selectItem(await getDb(), id);
}

let launch: Promise<void> | null = null;

/** Call at startup. Counts once per run of the app, even when an effect fires twice. */
export function recordLaunch(): Promise<void> {
  launch ??= getDb()
    .then((db) => writeLaunch(db, Paths.document.uri, Date.now()))
    .catch((error: unknown) => {
      launch = null;
      throw error;
    });
  return launch;
}

export async function getSurvivalReport(): Promise<SurvivalReport> {
  const db = await getDb();
  const items = await selectItems(db);
  return {
    ...(await readLaunches(db)),
    items: items.length,
    missingFiles: countMissingFiles(items),
  };
}
