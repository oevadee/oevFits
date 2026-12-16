import { deleteItem, insertItem, selectItem, selectItems, updateItem } from './items';
import { readLaunches, writeLaunch } from './launches';
import { migrate, MIGRATIONS } from './migrations';
import type { SqlDb } from './sql';
import { createNodeDb, makeItem } from './testing';

let db: SqlDb;
const version = async () =>
  (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []))?.user_version;

beforeEach(async () => {
  db = createNodeDb();
  await migrate(db);
});

describe('migrate', () => {
  it('creates the tables and records the version', async () => {
    const tables = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
      [],
    );
    expect(tables.map((t) => t.name)).toEqual(['lab_items', 'meta']);
    expect(await version()).toBe(MIGRATIONS.length);
  });

  it('keeps data when run twice', async () => {
    await insertItem(db, makeItem());
    await migrate(db);
    expect(await selectItems(db)).toHaveLength(1);
    expect(await version()).toBe(MIGRATIONS.length);
  });

  it('runs only new steps', async () => {
    await insertItem(db, makeItem());
    const next = [...MIGRATIONS, 'ALTER TABLE lab_items ADD COLUMN extra TEXT'];
    await migrate(db, next);
    await migrate(db, next);
    expect(await version()).toBe(MIGRATIONS.length + 1);
    expect(await selectItems(db)).toHaveLength(1);
  });

  it('rolls a failing step back completely', async () => {
    const broken = [...MIGRATIONS, 'CREATE TABLE half (id TEXT); INSERT INTO nope VALUES (1)'];
    await expect(migrate(db, broken)).rejects.toThrow('nope');
    expect(await version()).toBe(MIGRATIONS.length);
    await expect(db.getAllAsync('SELECT * FROM half', [])).rejects.toThrow('no such table');
  });

  it('refuses a database from a newer build', async () => {
    await db.execAsync('PRAGMA user_version = 99');
    await expect(migrate(db)).rejects.toThrow('newer build');
  });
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
