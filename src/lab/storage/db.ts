import { openDatabaseAsync } from 'expo-sqlite';

import { migrate } from './migrations';
import type { SqlDb } from './sql';

let opening: Promise<SqlDb> | null = null;

async function open(): Promise<SqlDb> {
  const db = await openDatabaseAsync('oevfits.db');
  try {
    await db.execAsync('PRAGMA journal_mode = WAL');
    await migrate(db);
    return db;
  } catch (error) {
    await db.closeAsync().catch(() => {});
    throw error;
  }
}

/** Every caller shares one connection, also while it is still opening. Retries after a failure. */
export function getDb(): Promise<SqlDb> {
  opening ??= open().catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}
