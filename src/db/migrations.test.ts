import { createHash } from 'node:crypto';

import { migrate, MIGRATIONS } from './migrations';
import type { SqlDb } from './sql';
import { createNodeDb } from './testing';

let db: SqlDb;
const version = async () =>
  (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []))?.user_version;
const all = (table: string) => db.getAllAsync(`SELECT * FROM ${table}`, []);

const LAB_ROW = `INSERT INTO lab_items VALUES
  ('a', 1000, 'shoes', 'keep', 'zażółć', 'webp', 'lab/a/cutout.webp', 'lab/a/thumbnail.png',
   'lab/a/original.jpg', 900, 1200, 204800, NULL, 1, 1, 320.4, 80.6)`;

beforeEach(() => {
  db = createNodeDb();
});

it('never changes the step that is already on the phone', () => {
  expect(createHash('sha256').update(MIGRATIONS[0] ?? '').digest('hex')).toBe(
    '54db4495e514cb4e300e5f0830f6dc8a65fefc7bfc87267791d625c37df70dbc',
  );
});

it('keeps every row when a version 1 database is upgraded', async () => {
  await migrate(db, MIGRATIONS.slice(0, 1));
  expect(await version()).toBe(1);
  await db.execAsync(LAB_ROW);
  await db.execAsync("INSERT INTO meta VALUES ('launchCount', '7'), ('documentUri', 'file:///A/')");
  const before = { items: await all('lab_items'), meta: await all('meta') };
  expect(before.items).toHaveLength(1);

  await migrate(db);

  expect(await version()).toBe(MIGRATIONS.length);
  expect({ items: await all('lab_items'), meta: await all('meta') }).toEqual(before);
  expect(await all('garments')).toEqual([]);
});

it('keeps clothes from phase 1, without formality and with the new patterns', async () => {
  await migrate(db, MIGRATIONS.slice(0, 2));
  for (const [i, pattern] of ['solid', 'striped', 'checked', 'print', 'other'].entries()) {
    await db.execAsync(`INSERT INTO garments VALUES
      ('g${i}', 1, 2, NULL, 'Bluza', 'hoodie', '["winter"]', 4, 2, '${pattern}', '[]', 1, 'laundry', 'ciepła')`);
  }
  await migrate(db);
  const rows = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM garments ORDER BY id', []);
  expect(rows.map((row) => row.pattern)).toEqual(['solid', 'pattern', 'pattern', 'graphic', 'pattern']);
  expect(rows[0]).toEqual({
    id: 'g0', created_at: 1, updated_at: 2, deleted_at: null, name: 'Bluza', category: 'hoodie',
    seasons: '["winter"]', warmth: 4, pattern: 'solid', colors: '[]', rain_ok: 1, status: 'laundry', note: 'ciepła',
  });
});

it('creates the tables of a new database', async () => {
  await migrate(db);
  const tables = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    [],
  );
  expect(tables.map((t) => t.name)).toEqual([
    'garment_photos', 'garments', 'lab_items', 'meta', 'outfit_items', 'outfits', 'wears', 'weather_cache',
  ]);
  expect(await version()).toBe(MIGRATIONS.length);
});

it('runs only new steps, and each one once', async () => {
  await migrate(db);
  await db.execAsync(LAB_ROW);
  const next = [...MIGRATIONS, 'ALTER TABLE lab_items ADD COLUMN extra TEXT'];
  await migrate(db, next);
  await migrate(db, next);
  expect(await version()).toBe(MIGRATIONS.length + 1);
  expect(await all('lab_items')).toHaveLength(1);
});

it('rolls a failing step back completely', async () => {
  await migrate(db);
  const broken = [...MIGRATIONS, 'CREATE TABLE half (id TEXT); INSERT INTO nope VALUES (1)'];
  await expect(migrate(db, broken)).rejects.toThrow('nope');
  expect(await version()).toBe(MIGRATIONS.length);
  await expect(all('half')).rejects.toThrow('no such table');
});

it('refuses a database from a newer build', async () => {
  await db.execAsync('PRAGMA user_version = 99');
  await expect(migrate(db)).rejects.toThrow('newer build');
});
