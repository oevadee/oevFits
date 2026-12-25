import { serialize, type Db } from '@oevfits/core/db/sql';
import { openDatabaseAsync } from 'expo-sqlite';

import { migrate } from './migrations';

let opening: Promise<Db> | null = null;

async function open(): Promise<Db> {
  const db = await openDatabaseAsync('oevfits.db');
  try {
    await db.execAsync('PRAGMA journal_mode = WAL');
    await db.execAsync('PRAGMA foreign_keys = ON');
    await migrate(db);
    return serialize(db);
  } catch (error) {
    await db.closeAsync().catch(() => {});
    throw error;
  }
}

/** Every caller shares one connection, also while it is still opening. Retries after a failure. */
export function getDb(): Promise<Db> {
  opening ??= open().catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}
