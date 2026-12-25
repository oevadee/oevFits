import type { SqlDb } from '@oevfits/core/db/sql';
import { createHash } from 'node:crypto';

import { migrate, MIGRATIONS } from './migrations';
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

it('drops only the cutout lab when a version 4 database is upgraded', async () => {
  await migrate(db, MIGRATIONS.slice(0, 4));
  expect(await version()).toBe(4);
  await db.execAsync(LAB_ROW);
  await db.execAsync("INSERT INTO meta VALUES ('launchCount', '7'), ('documentUri', 'file:///A/')");
  await db.execAsync(`
    INSERT INTO garments VALUES
      ('g1', 1, 2, NULL, 'Bluza', 'hoodie', '["winter"]', 4, 'solid', '[{"hex":"#112233","share":1}]', 0, 'available', 'ciepła'),
      ('g2', 3, 4, 5, '', 'shoes', '[]', 2, 'graphic', '[]', 1, 'archived', '');
    INSERT INTO garment_photos VALUES
      ('p1', 'g1', 1, 1, NULL, 'garments/g1/p1/cutout.webp', 'garments/g1/p1/thumbnail.png', 'garments/g1/p1/original.jpg', 9, 12);
    INSERT INTO outfits VALUES ('o1', 1, 2, NULL, '2026-12-16', 0, 'chosen', 0.7, '{"warmth":1}', 0);
    INSERT INTO outfit_items VALUES ('o1', 'mid', 'g1'), ('o1', 'shoes', 'g2');
    INSERT INTO wears VALUES ('w1', 1, 2, NULL, '2026-12-16', 'o1', '{"code":3}');
    INSERT INTO weather_cache VALUES ('2026-12-17', 'Warszawa', 9, '{"code":3}');`);
  const tables = ['garments', 'garment_photos', 'outfits', 'outfit_items', 'wears', 'weather_cache'];
  const rows = async () => Object.fromEntries(await Promise.all(tables.map(async (t) => [t, await all(t)])));
  const before = await rows();
  expect(before.garments).toHaveLength(2);

  await migrate(db);

  expect(await version()).toBe(MIGRATIONS.length);
  // Clothes only gained their occasions, untagged.
  const garments = (before.garments as Record<string, unknown>[]).map((row) => ({ ...row, occasions: '[]' }));
  expect(await rows()).toEqual({ ...before, garments });
  expect(await all('ratings')).toEqual([]);
  await expect(all('lab_items')).rejects.toThrow('no such table');
});

it('upgrades a version 1 database', async () => {
  await migrate(db, MIGRATIONS.slice(0, 1));
  await db.execAsync(LAB_ROW);
  await migrate(db);
  expect(await version()).toBe(MIGRATIONS.length);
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
    occasions: '[]',
  });
});

it('creates the tables of a new database', async () => {
  await migrate(db);
  const tables = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    [],
  );
  expect(tables.map((t) => t.name)).toEqual([
    'garment_photos', 'garments', 'outbox', 'outfit_items', 'outfits', 'ratings', 'sync_state', 'wears',
    'weather_cache',
  ]);
  expect(await version()).toBe(MIGRATIONS.length);
});

it('runs only new steps, and each one once', async () => {
  await migrate(db);
  await db.execAsync("INSERT INTO weather_cache VALUES ('2026-12-17', '', 9, '{}')");
  const next = [...MIGRATIONS, 'ALTER TABLE weather_cache ADD COLUMN extra TEXT'];
  await migrate(db, next);
  await migrate(db, next);
  expect(await version()).toBe(MIGRATIONS.length + 1);
  expect(await all('weather_cache')).toHaveLength(1);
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

it('queues existing rows, and every later change, for the cloud', async () => {
  await migrate(db, MIGRATIONS.slice(0, 6));
  const add = (id: string) =>
    db.execAsync(`INSERT INTO garments (id, created_at, updated_at, deleted_at, name, category, seasons, warmth, pattern, colors, rain_ok, status, note) VALUES
      ('${id}', 1, 2, NULL, '', 'hoodie', '[]', 4, 'solid', '[]', 1, 'available', '')`);
  await add('old');
  await migrate(db);
  const queue = () => db.getAllAsync('SELECT kind, row_id, version, attempts FROM outbox ORDER BY row_id DESC', []);
  expect(await queue()).toEqual([{ kind: 'garments', row_id: 'old', version: 1, attempts: 0 }]);
  await add('new');
  await db.execAsync("UPDATE outbox SET attempts = 3; UPDATE garments SET note = 'x' WHERE id = 'old'");
  expect(await queue()).toEqual([
    { kind: 'garments', row_id: 'old', version: 2, attempts: 0 },
    { kind: 'garments', row_id: 'new', version: 1, attempts: 3 },
  ]);
  // An upsert must count as a change too, or restoring a backup would never reach the cloud.
  await db.execAsync(`INSERT INTO garments (id, created_at, updated_at, deleted_at, name, category, seasons, warmth, pattern, colors, rain_ok, status, note) VALUES
    ('new', 1, 3, NULL, '', 'hoodie', '[]', 4, 'solid', '[]', 1, 'available', 'y')
    ON CONFLICT (id) DO UPDATE SET note = excluded.note`);
  expect(await queue()).toContainEqual({ kind: 'garments', row_id: 'new', version: 2, attempts: 0 });
});
