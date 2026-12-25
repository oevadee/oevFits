import type { Db, SqlDb } from '@oevfits/core/db/sql';

import type { Cloud, User } from './cloud';
import { forgetProfile } from './profile';
import { SYNC_KINDS, type SyncKind } from './types';

type Key = 'account' | 'last_synced_at' | 'checked_at' | 'unsettled' | `rev:${SyncKind}`;

export async function getState(db: SqlDb, key: Key): Promise<string | null> {
  return (await db.getFirstAsync<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', [key]))?.value ?? null;
}

export async function setState(db: SqlDb, key: Key, value: string | null): Promise<void> {
  if (value === null) await db.runAsync('DELETE FROM sync_state WHERE key = ?', [key]);
  else await db.runAsync('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)', [key, value]);
}

/** The account this phone syncs with. It is remembered after signing out, to notice another one. */
export type Account = User & { signedIn: boolean };

export async function getAccount(db: SqlDb): Promise<Account | null> {
  const value = await getState(db, 'account');
  return value === null ? null : (JSON.parse(value) as Account);
}

export const setAccount = (db: SqlDb, account: Account) => setState(db, 'account', JSON.stringify(account));

/**
 * Ties the phone to the account that signed in. After another account, everything is sent again and
 * read from the start. Resolves to false, and changes nothing, when both the phone and that account
 * hold a wardrobe: they could never be taken apart again.
 */
export async function adoptAccount(db: Db, cloud: Cloud, user: User): Promise<boolean> {
  const known = await getAccount(db);
  const isOther = known !== null && known.id !== user.id;
  if (isOther) {
    const garment = await db.getFirstAsync('SELECT id FROM garments UNION ALL SELECT id FROM outfits LIMIT 1', []);
    if (garment && (await cloud.hasWardrobe())) return false;
  }
  await db.transaction(async (tx) => {
    if (isOther) {
      // Where the old account stood, and what of it was still on the way.
      await tx.runAsync('DELETE FROM sync_state', []);
      await tx.runAsync('DELETE FROM outbox', []);
      for (const kind of SYNC_KINDS) await tx.runAsync(`INSERT INTO outbox (kind, row_id) SELECT '${kind}', id FROM ${kind}`, []);
    }
    await setAccount(tx, { ...user, signedIn: true });
  });
  if (isOther) forgetProfile();
  return true;
}

export type Counts = { waiting: number; refused: number; downloading: number };

export async function countWork(db: SqlDb): Promise<Counts> {
  return (
    (await db.getFirstAsync<Counts>(
      `SELECT (SELECT COUNT(*) FROM outbox) AS waiting,
         (SELECT COUNT(*) FROM outbox WHERE attempts > 0) AS refused,
         (SELECT COUNT(*) FROM sync_state WHERE key LIKE 'photo:%' AND value = 'arriving') AS downloading`,
      [],
    )) ?? { waiting: 0, refused: 0, downloading: 0 }
  );
}
