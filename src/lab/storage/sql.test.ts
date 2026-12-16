import { migrate } from '@/db/migrations';
import type { SqlDb } from '@/db/sql';
import { createNodeDb } from '@/db/testing';

import { deleteItem, insertItem, selectItem, selectItems, updateItem } from './items';
import { readLaunches, writeLaunch } from './launches';
import { makeItem } from './testing';

let db: SqlDb;

beforeEach(async () => {
  db = createNodeDb();
  await migrate(db);
});

describe('items', () => {
  it.each([true, false, null])('round-trips every field with webpKeptAlpha %s', async (kept) => {
    const item = makeItem({ webpKeptAlpha: kept, webpBytes: kept === null ? null : 10 });
    await insertItem(db, item);
    expect(await selectItem(db, 'a')).toEqual(item);
  });

  it('lists newest first, also within the same millisecond', async () => {
    await insertItem(db, makeItem({ id: 'old', createdAt: 1 }));
    await insertItem(db, makeItem({ id: 'tie-1', createdAt: 5 }));
    await insertItem(db, makeItem({ id: 'tie-2', createdAt: 5 }));
    expect((await selectItems(db)).map((i) => i.id)).toEqual(['tie-2', 'tie-1', 'old']);
  });

  it('updates only the given fields and can clear a note', async () => {
    await insertItem(db, makeItem({ note: 'hello' }));
    expect(await updateItem(db, 'a', { verdict: 'reject' })).toBe(true);
    expect(await selectItem(db, 'a')).toEqual(makeItem({ note: 'hello', verdict: 'reject' }));
    await updateItem(db, 'a', { note: '', scenario: 'shoes' });
    expect(await selectItem(db, 'a')).toMatchObject({ note: '', scenario: 'shoes' });
  });

  it('reports items that do not exist', async () => {
    expect(await updateItem(db, 'x', { note: 'n' })).toBe(false);
    expect(await deleteItem(db, 'x')).toBe(false);
    expect(await selectItem(db, 'x')).toBeNull();
  });
});

describe('launches', () => {
  it('starts at zero', async () => {
    expect(await readLaunches(db)).toEqual({ firstLaunchAt: 0, launchCount: 0, containerMoves: 0 });
  });

  it('counts a move only when the folder differs from the last one', async () => {
    await writeLaunch(db, 'file:///A/', 100);
    expect(await readLaunches(db)).toEqual({ firstLaunchAt: 100, launchCount: 1, containerMoves: 0 });
    await writeLaunch(db, 'file:///A/', 200);
    await writeLaunch(db, 'file:///B/', 300);
    await writeLaunch(db, 'file:///B/', 400);
    await writeLaunch(db, 'file:///A/', 500);
    expect(await readLaunches(db)).toEqual({ firstLaunchAt: 100, launchCount: 5, containerMoves: 2 });
  });
});
