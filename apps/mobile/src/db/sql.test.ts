import { serialize, type Db } from '@oevfits/core/db/sql';

import { createNodeDb } from './testing';

let db: Db;
const count = async () =>
  (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM t', []))?.n;

beforeEach(async () => {
  db = serialize(createNodeDb());
  await db.execAsync('CREATE TABLE t (id INTEGER PRIMARY KEY)');
});

it('keeps other writes out of a transaction that rolls back', async () => {
  const failing = db.transaction(async (tx) => {
    await tx.runAsync('INSERT INTO t VALUES (1)', []);
    await new Promise((resolve) => setTimeout(resolve, 5));
    throw new Error('stop');
  });
  const other = db.runAsync('INSERT INTO t VALUES (2)', []);
  await expect(failing).rejects.toThrow('stop');
  await other;
  expect(await db.getAllAsync('SELECT id FROM t', [])).toEqual([{ id: 2 }]);
});

it('commits, returns the result and goes on after a failed call', async () => {
  await expect(db.execAsync('nonsense')).rejects.toThrow();
  const result = await db.transaction(async (tx) => {
    await tx.runAsync('INSERT INTO t VALUES (1)', []);
    return 'done';
  });
  expect(result).toBe('done');
  expect(await count()).toBe(1);
});
