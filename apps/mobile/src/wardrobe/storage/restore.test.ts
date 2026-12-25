import type { OutfitPlan } from '@oevfits/core/outfits/types';
import { defaultDetails } from '@oevfits/core/wardrobe/categories';
import type { Garment, NewGarment } from '@oevfits/core/wardrobe/types';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { BackupManifest } from './manifest';

const mockRoot = { current: '' };
const mockUnzip = jest.fn();
const mockCopyFails = { path: '' };

// A folder stands in for the zip file.
jest.mock('garment-cutout', () => ({
  zipDirectory: async (uri: string, name: string) => {
    const zip = `${mockRoot.current}/${name}.zip`;
    jest.requireActual<typeof import('node:fs')>('node:fs')
      .cpSync(uri.replace('file://', ''), `${zip}/${name}`, { recursive: true });
    return { uri: `file://${zip}`, bytes: 1 };
  },
  unzip: (uri: string, name: string) => mockUnzip(uri, name),
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } } }));
jest.mock('expo-file-system', () => {
  const fs = jest.requireActual<typeof import('node:fs')>('node:fs');
  const fake = jest.requireActual<typeof import('@/db/testing')>('@/db/testing').createFakeFileSystem(mockRoot);
  class File extends fake.File {
    async text() {
      return fs.readFileSync(this.path, 'utf8');
    }
    override async copy(to: InstanceType<typeof fake.File>) {
      if (mockCopyFails.path && this.path.includes(mockCopyFails.path)) throw new Error('disk full');
      await super.copy(to);
    }
  }
  return { ...fake, Paths: fake.Paths, File };
});
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async (name: string) =>
    jest.requireActual<typeof import('@/db/testing')>('@/db/testing')
      .createNodeDb(`${mockRoot.current}/Documents/${name}`),
}));

type App = typeof import('./index') & {
  outfits: typeof import('@/outfits/storage');
  ratings: typeof import('@/ratings/storage');
  sql: (query: string) => Promise<Record<string, unknown>[]>;
};

const roots: string[] = [];
const docs = (path: string) => join(mockRoot.current, 'Documents', path);
const read = (path: string) => readFileSync(docs(path), 'utf8');
const ALL = { statuses: ['available', 'laundry', 'archived'] as const };
const list = (app: App) => app.listGarments({ statuses: [...ALL.statuses] });

/** Starts the app on a phone. Without `root` it is a new, empty one. */
function startApp(root = mkdtempSync(join(tmpdir(), 'restore-'))): App {
  mockRoot.current = root;
  roots.push(root);
  for (const name of ['Documents', 'Caches']) mkdirSync(join(root, name), { recursive: true });
  jest.resetModules();
  return {
    ...(require('./index') as typeof import('./index')),
    outfits: require('@/outfits/storage'),
    ratings: require('@/ratings/storage'),
    sql: async (query) => {
      const { getDb } = require('@/db/db') as typeof import('@/db/db');
      return (await getDb()).getAllAsync(query, []);
    },
  };
}

function files(label: string) {
  const uri = (kind: string) => {
    const path = join(mockRoot.current, 'Caches', `${label}-${kind}`);
    writeFileSync(path, `${label}-${kind}`);
    return `file://${path}`;
  };
  return { cutoutUri: uri('c'), thumbnailUri: uri('t'), originalUri: uri('o') };
}
const photo = (label: string): NewGarment['photo'] => ({ ...files(label), format: 'webp', width: 9, height: 12 });
const add = (app: App, name: string, more: Partial<NewGarment> = {}) =>
  app.addGarment({ ...defaultDetails('hoodie'), name, photo: photo(name), ...more });
const plan = (ids: [string, string]): OutfitPlan => ({
  items: [{ slot: 'mid', garmentId: ids[0] }, { slot: 'shoes', garmentId: ids[1] }],
  score: 0.7, breakdown: { warmth: 1, taste: 0.5, colour: 0.5, freshness: 1, pattern: 0 }, rare: true,
});

async function restore(app: App, uri: string) {
  const preview = await app.inspectBackup(uri);
  const result = await app.restoreBackup(preview);
  app.discardBackup(preview);
  return { preview, result };
}

/** A backup that was written by hand. */
function makeZip(manifest: unknown, contents: Record<string, string> = {}): string {
  const zip = mkdtempSync(join(tmpdir(), 'zip-'));
  roots.push(zip);
  const all = { 'manifest.json': typeof manifest === 'string' ? manifest : JSON.stringify(manifest), ...contents };
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(join(zip, 'top', path, '..'), { recursive: true });
    writeFileSync(join(zip, 'top', path), text);
  }
  return `file://${zip}`;
}
const oldGarment = (overrides: object = {}) => ({
  id: 'old-1', createdAt: 5, updatedAt: 6, name: 'Bluza', category: 'hoodie', seasons: ['winter'], warmth: 4,
  formality: 2, pattern: 'striped', colors: [{ hex: '#112233', share: 1 }], rainOk: true, status: 'laundry', note: 'x',
  photo: {
    cutoutPath: 'garments/old-1/p/cutout.webp', thumbnailPath: 'garments/old-1/p/thumbnail.png',
    originalPath: 'garments/old-1/p/original.jpg', width: 3, height: 4,
  },
  ...overrides,
});
const oldFiles = {
  'garments/old-1/p/cutout.webp': 'C', 'garments/old-1/p/thumbnail.png': 'T', 'garments/old-1/p/original.jpg': 'O',
};
const oldManifest = (...garments: object[]) => ({
  format: 'oevfits-backup', formatVersion: 1, appVersion: '0.2.0', exportedAt: '2026-12-01T10:00:00.000Z',
  missingPhotos: [], garments, labItems: [],
});

let clock = 1_000_000;
beforeEach(() => {
  // Every change gets its own time.
  jest.spyOn(Date, 'now').mockImplementation(() => (clock += 10));
  mockCopyFails.path = '';
  mockUnzip.mockReset().mockImplementation(async (uri: string, name: string) => {
    const target = join(mockRoot.current, 'Caches', name);
    cpSync(uri.replace('file://', ''), target, { recursive: true });
    return { uri: `file://${target}/` };
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const withoutPaths = ({ photo: { width, height }, ...garment }: Garment) => ({ ...garment, width, height });

it('brings everything back on an empty phone, and nothing twice', async () => {
  const first = startApp();
  const hoodie = await add(first, 'hoodie', { status: 'archived', pattern: 'jersey', rainOk: true });
  const shoes = await add(first, 'shoes', { category: 'shoes' });
  await first.updateGarment(shoes.id, { note: 'later' });
  const [worn, rejected] = await first.outfits.saveDayOutfits(
    '2026-12-16', [plan([hoodie.id, shoes.id]), plan([hoodie.id, shoes.id])], 'append',
  );
  const weather = {
    date: '2026-12-16', feelsDay: 1, feelsHigh: 2, feelsLow: 0, rainChance: 5, rainMm: 0, wet: false, code: 3,
    source: 'forecast', fetchedAt: 9,
  } as const;
  await first.outfits.chooseOutfit(worn?.id ?? '', weather);
  await first.outfits.rejectOutfit(rejected?.id ?? '');
  await first.ratings.saveRating((await first.ratings.getWornDay('2026-12-16'))?.wearId ?? '', {
    look: 5, feel: 4, comfort: 3, warmth: 'cold', note: 'zimno',
  });
  const rated = await first.ratings.getWornDay('2026-12-16');
  expect(rated?.rating?.look).toBe(5);
  const before = await list(first);
  const history = await first.outfits.getHistory('2026-12-17');
  const getWears = async (app: App) =>
    (await app.sql('SELECT * FROM wears')).map((wear) => ({ ...wear, weather: JSON.parse(String(wear.weather)) }));
  const wears = await getWears(first);
  expect(wears).toMatchObject([{ weather }]);
  const { uri } = await first.exportBackup();

  const second = startApp();
  const heard = jest.fn();
  second.subscribe(heard);
  const { preview, result } = await restore(second, uri);
  expect(preview).toMatchObject({
    added: 2, updated: 0, repaired: 0, unchanged: 0, older: 0, unreadable: 0, missingPhotos: 0,
    outfits: 2, ratings: 1, exportedAt: expect.any(Number),
  });
  expect(result).toEqual({
    added: 2, updated: 0, repaired: 0, skipped: 0, failed: 0, missingPhotos: 0, outfits: 2, ratings: 1,
  });
  expect(heard).toHaveBeenCalledTimes(1);
  const after = await list(second);
  expect(after.map(withoutPaths)).toEqual(before.map(withoutPaths));
  expect(read(after.find((g) => g.id === hoodie.id)?.photo.originalPath ?? '')).toBe('hoodie-o');
  expect(await second.outfits.getHistory('2026-12-17')).toEqual(history);
  expect(await getWears(second)).toEqual(wears);
  expect(await second.ratings.getWornDay('2026-12-16')).toEqual(rated);
  expect(readdirSync(join(mockRoot.current, 'Caches'))).toEqual([]);

  const again = await restore(second, uri);
  expect(again.preview).toMatchObject({ added: 0, updated: 0, unchanged: 2, outfits: 0, ratings: 0 });
  expect(again.result).toMatchObject({ added: 0, skipped: 2, failed: 0 });
  expect(await list(second)).toEqual(after);
  expect(heard).toHaveBeenCalledTimes(1);
});

it('never replaces anything newer, and never deletes', async () => {
  const app = startApp();
  const changed = await add(app, 'changed');
  const same = await add(app, 'same');
  const deleted = await add(app, 'deleted');
  const { uri } = await app.exportBackup();
  await app.updateGarment(changed.id, { name: 'newer' });
  await app.replacePhoto(changed.id, photo('newer'));
  await app.deleteGarment(deleted.id);
  const extra = await add(app, 'extra');
  const before = await list(app);

  const { preview, result } = await restore(app, uri);
  expect(preview).toMatchObject({ added: 0, updated: 0, unchanged: 1, older: 2, missingPhotos: 0 });
  expect(result).toMatchObject({ added: 0, updated: 0, skipped: 3 });
  expect(await list(app)).toEqual(before);
  expect(before.map((g) => g.id).sort()).toEqual([changed.id, same.id, extra.id].sort());
});

it('updates older garments, and brings a deleted one back only when it changed later', async () => {
  const app = startApp();
  const garment = await add(app, 'old');
  const deleted = await add(app, 'deleted');
  const root = mockRoot.current;
  const copy = mkdtempSync(join(tmpdir(), 'copy-'));
  cpSync(root, copy, { recursive: true });
  await app.deleteGarment(deleted.id);

  // The same wardrobe on another phone, where both were changed afterwards.
  const other = startApp(copy);
  await other.updateGarment(garment.id, { name: 'new', warmth: 5 });
  await other.replacePhoto(garment.id, photo('new'));
  await other.updateGarment(deleted.id, { name: 'alive' });
  const { uri } = await other.exportBackup();

  const back = startApp(root);
  expect((await restore(back, uri)).result).toMatchObject({ added: 1, updated: 1, failed: 0 });
  const now = await back.getGarment(garment.id);
  expect(now).toMatchObject({ name: 'new', warmth: 5, createdAt: garment.createdAt });
  expect(read(now?.photo.cutoutPath ?? '')).toBe('new-c');
  expect((await back.getGarment(deleted.id))?.name).toBe('alive');
  // Left for the daily clean-up.
  expect(existsSync(docs(garment.photo.cutoutPath))).toBe(true);
});

it('restores lost photos of garments that are not newer, without touching the rest', async () => {
  const app = startApp();
  const garment = await add(app, 'a');
  const { uri } = await app.exportBackup();
  await app.updateGarment(garment.id, { name: 'newer name' });
  rmSync(docs(garment.photo.cutoutPath));
  const newer = await app.getGarment(garment.id);

  const { preview, result } = await restore(app, uri);
  expect(preview).toMatchObject({ repaired: 1, older: 0, missingPhotos: 0 });
  expect(result).toMatchObject({ repaired: 1, updated: 0 });
  const now = await app.getGarment(garment.id);
  expect(now).toEqual({ ...newer, photo: expect.anything() });
  expect(read(now?.photo.cutoutPath ?? '')).toBe('a-c');
  expect(await app.getMissingPhotoCount()).toBe(0);
});

it('keeps a complete photo when the backup lacks files of its own', async () => {
  const app = startApp();
  const garment = await add(app, 'phone');
  const { id } = garment;
  const manifest = oldManifest(oldGarment({ id, name: 'backup', updatedAt: 2_000_000_000 }));
  const { result } = await restore(app, makeZip(manifest, { 'garments/old-1/p/cutout.webp': 'C' }));
  expect(result).toMatchObject({ updated: 1, missingPhotos: 0 });
  expect(await app.getGarment(id)).toMatchObject({ name: 'backup', photo: garment.photo });
});

it('adds a garment whose photos are gone, and counts them', async () => {
  const app = startApp();
  const zip = makeZip(oldManifest(oldGarment()), { 'garments/old-1/p/cutout.webp': 'C' });
  const { preview, result } = await restore(app, zip);
  expect([preview.missingPhotos, result.missingPhotos]).toEqual([2, 2]);
  expect(read((await app.getGarment('old-1'))?.photo.cutoutPath ?? '')).toBe('C');
  expect(await app.getMissingPhotoCount()).toBe(2);
});

it('reads a backup of app 0.2.0', async () => {
  const app = startApp();
  const patterns = ['solid', 'striped', 'checked', 'print', 'other'];
  const zip = makeZip(oldManifest(...patterns.map((pattern, i) => oldGarment({ id: `g${i}`, pattern }))), oldFiles);
  expect((await app.inspectBackup(zip)).exportedAt).toBe(Date.UTC(2026, 11, 1, 10));
  expect((await restore(app, zip)).result).toMatchObject({ added: 5, failed: 0, missingPhotos: 0 });
  const garments = await Promise.all(patterns.map((_, i) => app.getGarment(`g${i}`)));
  expect(garments.map((g) => g?.pattern)).toEqual(['solid', 'pattern', 'pattern', 'graphic', 'pattern']);
  const { formality, photo: _photo, ...expected } = oldGarment({ id: 'g0', pattern: 'solid' });
  // Older backups have no occasions: the clothes come back untagged.
  expect(garments[0]).toEqual({ ...expected, occasions: [], photo: expect.objectContaining({ width: 3, height: 4 }) });
});

it('ignores the lab items of older backups', async () => {
  const app = startApp();
  const lab = {
    id: 'lab-1', createdAt: 1, scenario: 'shoes', verdict: 'keep', note: '', format: 'webp', width: 1, height: 1,
    cutoutPath: 'lab/lab-1/cutout.webp', thumbnailPath: 'lab/lab-1/thumbnail.png', originalPath: 'lab/lab-1/original.jpg',
  };
  const zip = makeZip({ ...oldManifest(oldGarment()), formatVersion: 2, labItems: [lab, null, 7] }, {
    ...oldFiles, 'lab/lab-1/cutout.webp': 'L',
  });
  const progress = jest.fn();
  const preview = await app.inspectBackup(zip);
  expect(preview).toMatchObject({ added: 1, unreadable: 0, missingPhotos: 0 });
  expect(await app.restoreBackup(preview, progress)).toEqual({
    added: 1, updated: 0, repaired: 0, skipped: 0, failed: 0, missingPhotos: 0, outfits: 0, ratings: 0,
  });
  expect(progress.mock.calls).toEqual([[1, 1]]);
  expect(existsSync(docs('lab'))).toBe(false);
});

it('refuses hostile entries and repairs harmless ones', async () => {
  const app = startApp();
  const withPhoto = (paths: object) => ({ photo: { ...oldGarment().photo, ...paths } });
  const bad = [
    { id: '../../evil' }, { id: '' }, { id: 7 }, { updatedAt: 'x' }, { createdAt: -1 }, { updatedAt: 1e17 }, { photo: null },
    ...[
      '../oevfits.db', '/etc/passwd.webp', 'garments/../../x/cutout.webp', 'garments/./a/cutout.webp',
      'lab/a/b/cutout.webp', 'garments/a/b/cutout.db', 'garments//b/cutout.webp', 'garments/a\\b/c/cutout.webp',
      'file:///x/y/cutout.webp', 'garments/%2e%2e/b/cutout.webp',
    ].map((cutoutPath) => withPhoto({ cutoutPath })),
    withPhoto({ width: 0 }), withPhoto({ height: 1.5 }),
  ].map((change, i) => oldGarment({ id: `bad-${i}`, ...change }));
  const odd = oldGarment({
    name: 5, category: 'cape', seasons: ['winter', 'monsoon'], warmth: 99, pattern: 'constructor', colors: [null, { hex: 'red' }],
    rainOk: 'yes', status: 'burnt', note: {}, deletedAt: 1,
  });
  const { preview, result } = await restore(app, makeZip(oldManifest(...bad, null as never, odd), oldFiles));
  expect(preview).toMatchObject({ added: 1, unreadable: bad.length + 1 });
  expect(result).toMatchObject({ added: 1, failed: bad.length + 1 });
  expect(readdirSync(docs('garments'))).toEqual(['old-1']);
  expect(await list(app)).toEqual([expect.objectContaining({
    name: '', category: 'tshirt', seasons: ['spring', 'summer', 'autumn', 'winter'], warmth: 5, pattern: 'solid', colors: [], rainOk: false,
    status: 'available', note: '',
  })]);
});

it('goes on after a garment that fails, leaves nothing half done, and can be repeated', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const first = startApp();
  for (const name of ['a', 'b', 'c']) await add(first, name);
  const failing = (await list(first))[1] as Garment;
  const { uri } = await first.exportBackup();

  const second = startApp();
  mockCopyFails.path = failing.photo.originalPath;
  const progress = jest.fn();
  const result = await second.restoreBackup(await second.inspectBackup(uri), progress);
  expect(result).toMatchObject({ added: 2, failed: 1 });
  expect(progress.mock.calls).toEqual([[1, 3], [2, 3], [3, 3]]);
  expect(warn).toHaveBeenCalled();
  expect(await second.getGarment(failing.id)).toBeNull();
  expect(readdirSync(docs(`garments/${failing.id}`))).toEqual([]);

  // As if the app was closed between copying the files and saving the garment.
  mkdirSync(docs(`garments/${failing.id}/half`), { recursive: true });
  mockCopyFails.path = '';
  expect((await restore(second, uri)).result).toMatchObject({ added: 1, skipped: 2, failed: 0 });
  expect(await second.getMissingPhotoCount()).toBe(0);
});

it('keeps what the phone says was worn on a day', async () => {
  const app = startApp();
  const [a, b] = [await add(app, 'a'), await add(app, 'b')];
  const day = '2026-12-16';
  const [first, other] = await app.outfits.saveDayOutfits(day, [plan([a.id, b.id]), plan([b.id, a.id])], 'append');
  await app.outfits.chooseOutfit(first?.id ?? '', null);
  const { uri } = await app.exportBackup();
  await app.outfits.chooseOutfit(other?.id ?? '', null);
  const before = await app.outfits.getDayOutfits(day);
  expect((await restore(app, uri)).result.outfits).toBe(0);
  expect(await app.outfits.getDayOutfits(day)).toEqual(before);

  // Even a later choice in the backup does not push it aside.
  const path = join(uri.replace('file://', ''), readdirSync(uri.replace('file://', ''))[0] ?? '', 'manifest.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8')) as BackupManifest;
  for (const row of [...manifest.outfits, ...manifest.wears]) row.updatedAt = 2_000_000_000;
  writeFileSync(path, JSON.stringify(manifest));
  await restore(app, uri);
  expect((await app.outfits.getDayOutfits(day)).map((o) => o.outcome)).toEqual(['shown', 'chosen']);
  expect(await app.sql('SELECT outfit_id FROM wears WHERE deleted_at IS NULL')).toEqual([{ outfit_id: other?.id }]);
});

it('restores a backup without ratings and keeps those on the phone', async () => {
  const app = startApp();
  const [a, b] = [await add(app, 'a'), await add(app, 'b')];
  const [outfit] = await app.outfits.saveDayOutfits('2026-12-16', [plan([a.id, b.id])], 'append');
  await app.outfits.chooseOutfit(outfit?.id ?? '', null);
  const { uri } = await app.exportBackup();
  const { wearId = '' } = (await app.ratings.getWornDay('2026-12-16')) ?? {};
  await app.ratings.saveRating(wearId, { look: 1, feel: 1, comfort: 1, warmth: 'hot', note: '' });
  const before = await app.ratings.getWornDay('2026-12-16');
  const path = join(uri.replace('file://', ''), readdirSync(uri.replace('file://', ''))[0] ?? '', 'manifest.json');
  const { ratings: _, ...manifest } = JSON.parse(readFileSync(path, 'utf8')) as BackupManifest;
  writeFileSync(path, JSON.stringify({ ...manifest, formatVersion: 2 }));
  expect((await restore(app, uri)).result).toMatchObject({ ratings: 0, failed: 0 });
  expect(await app.ratings.getWornDay('2026-12-16')).toEqual(before);
  expect((await restore(startApp(), uri)).result).toMatchObject({ added: 2, outfits: 1, ratings: 0, failed: 0 });
});

describe('a worn outfit with a deleted garment', () => {
  const day = '2026-12-16';
  const rating = { look: 5, feel: 4, comfort: 3, warmth: 'cold', note: '' } as const;

  async function wearAndDelete(app: App) {
    const [gone, kept] = [await add(app, 'gone', { name: 'Secret' }), await add(app, 'kept')];
    const [worn] = await app.outfits.saveDayOutfits(day, [plan([gone.id, kept.id]), plan([kept.id, gone.id])], 'append');
    await app.outfits.chooseOutfit(worn?.id ?? '', null);
    await app.ratings.saveRating((await app.ratings.getWornDay(day))?.wearId ?? '', rating);
    const before = (await app.exportBackup()).uri.replace('file://', '');
    cpSync(before, `${before}-before`, { recursive: true });
    await app.deleteGarment(gone.id);
    // The export writes to the same name.
    rmSync(before, { recursive: true });
    return { gone, kept, before: `file://${before}-before` };
  }

  it('moves to a new phone with its rating, and the garment stays deleted', async () => {
    const first = startApp();
    const { gone, kept, before } = await wearAndDelete(first);
    const history = await first.ratings.listWornDays();
    expect(history).toMatchObject([{ rating, outfit: { items: [{ garmentId: kept.id }] } }]);
    const { uri } = await first.exportBackup();
    const path = join(uri.replace('file://', ''), readdirSync(uri.replace('file://', ''))[0] ?? '', 'manifest.json');
    const manifest = JSON.parse(readFileSync(path, 'utf8')) as BackupManifest;
    expect(manifest.deletedGarments).toEqual([{
      id: gone.id, createdAt: gone.createdAt, updatedAt: expect.any(Number), deletedAt: expect.any(Number),
      category: 'hoodie', warmth: gone.warmth,
    }]);
    expect(manifest.outfits).toHaveLength(1);

    const second = startApp();
    const { preview, result } = await restore(second, uri);
    expect(preview).toMatchObject({ added: 1, outfits: 1, ratings: 1 });
    expect(result).toMatchObject({ added: 1, outfits: 1, ratings: 1, failed: 0, missingPhotos: 0 });
    expect(await second.ratings.listWornDays()).toEqual(history);
    expect((await list(second)).map(({ id }) => id)).toEqual([kept.id]);
    expect(await second.getGarment(gone.id)).toBeNull();
    expect(await second.getMissingPhotoCount()).toBe(0);
    expect((await restore(second, uri)).preview).toMatchObject({ added: 0, outfits: 0, ratings: 0 });
    // An older backup, where it was not deleted yet, does not bring it back either.
    expect((await restore(second, before)).result).toMatchObject({ added: 0, failed: 0 });
    expect(await second.getGarment(gone.id)).toBeNull();
  });

  it('never deletes a garment that is alive on the phone', async () => {
    const first = startApp();
    const { gone, before } = await wearAndDelete(first);
    const { uri } = await first.exportBackup();
    const second = startApp();
    await restore(second, before);
    const alive = await second.getGarment(gone.id);
    expect(alive).not.toBeNull();
    expect((await restore(second, uri)).result).toMatchObject({ failed: 0 });
    expect(await second.getGarment(gone.id)).toEqual(alive);
  });

  it('brings no deleted garments without a day they were worn', async () => {
    const app = startApp();
    const deleted = { id: 'nowhere', createdAt: 1, updatedAt: 2, deletedAt: 2, category: 'shoes', warmth: 3 };
    const outfit = {
      ...plan(['old-1', 'nowhere']), id: 'o', createdAt: 1, updatedAt: 1, date: day, position: 0, outcome: 'chosen',
    };
    const manifest = { ...oldManifest(oldGarment()), formatVersion: 3, deletedGarments: [deleted, { id: '../x' }, 4], outfits: [outfit] };
    const { preview, result } = await restore(app, makeZip(manifest, oldFiles));
    expect([preview.outfits, result.outfits, result.failed]).toEqual([0, 0, 0]);
    expect(await app.sql('SELECT id FROM garments')).toEqual([{ id: 'old-1' }]);
  });
});

it('leaves out outfits that miss a garment', async () => {
  const app = startApp();
  const outfit = {
    ...plan(['old-1', 'nowhere']), id: 'o', createdAt: 1, updatedAt: 1, date: '2026-12-01', position: 0, outcome: 'shown',
  };
  const zip = makeZip({ ...oldManifest(oldGarment()), formatVersion: 2, outfits: [outfit, { ...outfit, id: 'p', items: [] }], wears: 3 }, oldFiles);
  expect((await restore(app, zip)).result).toMatchObject({ added: 1, outfits: 0, failed: 0 });
  expect(await app.sql('SELECT * FROM outfits')).toEqual([]);
});

it.each([
  ['damaged', '{"format":'],
  ['not-a-backup', '[]'],
  ['not-a-backup', { format: 'other' }],
  ['damaged', { format: 'oevfits-backup' }],
  ['damaged', { ...oldManifest(), garments: 'none' }],
  ['newer-app', { ...oldManifest(), formatVersion: 4 }],
])('says when a file is %s, and cleans up', async (problem, manifest) => {
  const app = startApp();
  await expect(app.inspectBackup(makeZip(manifest))).rejects.toMatchObject({ problem });
  expect(readdirSync(join(mockRoot.current, 'Caches'))).toEqual([]);
});

it('tells a bad file from a full disk', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const app = startApp();
  mockUnzip.mockRejectedValueOnce(Object.assign(new Error('bad'), { code: 'ERR_CUTOUT_UNZIP' }));
  await expect(app.inspectBackup('x')).rejects.toMatchObject({ problem: 'damaged' });
  const full = Object.assign(new Error('full'), { code: 'ERR_CUTOUT_ZIP' });
  mockUnzip.mockRejectedValueOnce(full);
  await expect(app.inspectBackup('x')).rejects.toBe(full);
  const empty = makeZip('{}');
  rmSync(join(empty.replace('file://', ''), 'top', 'manifest.json'));
  await expect(app.inspectBackup(empty)).rejects.toMatchObject({ problem: 'not-a-backup' });
});
