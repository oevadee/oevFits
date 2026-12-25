import { defaultDetails } from '@oevfits/core/wardrobe/categories';
import type { NewGarment } from '@oevfits/core/wardrobe/types';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';


const mockRoot = { current: '' };
const mockZip = jest.fn();

jest.mock('garment-cutout', () => ({
  zipDirectory: (uri: string, name: string) => mockZip(uri, name),
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '9.8.7' } },
}));
jest.mock('expo-file-system', () => {
  const testing = jest.requireActual<typeof import('@/db/testing')>('@/db/testing');
  return testing.createFakeFileSystem(mockRoot);
});
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async (name: string) => {
    const testing = jest.requireActual<typeof import('@/db/testing')>('@/db/testing');
    return testing.createNodeDb(`${mockRoot.current}/Documents/${name}`);
  },
}));

type Storage = typeof import('./index');
let storage: Storage;

const docs = (...parts: string[]) => join(mockRoot.current, 'Documents', ...parts);
const cache = (...parts: string[]) => join(mockRoot.current, 'Caches', ...parts);
const folders = (...parts: string[]) =>
  existsSync(docs('garments', ...parts)) ? readdirSync(docs('garments', ...parts)) : [];

/** A second connection, to look at or damage rows behind the app's back. */
function sql(query: string): unknown[] {
  const db = new DatabaseSync(docs('oevfits.db'));
  try {
    return db.prepare(query).all();
  } finally {
    db.close();
  }
}

function makePhoto(label = 'first'): NewGarment['photo'] {
  for (const name of ['c', 't', 'o']) writeFileSync(cache(name), `${label}-${name}`);
  return {
    cutoutUri: `file://${cache('c')}`,
    thumbnailUri: `file://${cache('t')}`,
    originalUri: `file://${cache('o')}`,
    format: 'webp', width: 900, height: 1200,
  };
}

function makeInput(overrides: Partial<NewGarment> = {}): NewGarment {
  return {
    ...defaultDetails('tshirt'),
    colors: [{ hex: '#112233', share: 0.8 }],
    photo: makePhoto(),
    ...overrides,
  };
}

beforeEach(() => {
  mockRoot.current = mkdtempSync(join(tmpdir(), 'wardrobe-'));
  mkdirSync(docs());
  mkdirSync(cache());
  mockZip.mockReset();
  // A fresh registry gives every test its own connection.
  jest.resetModules();
  storage = require('./index') as Storage;
});
afterEach(() => {
  jest.restoreAllMocks();
  rmSync(mockRoot.current, { recursive: true, force: true });
});

describe('addGarment', () => {
  it('moves the files and reads back exactly what it returned', async () => {
    const garment = await storage.addGarment(makeInput({ name: 'Tee', rainOk: true }));
    expect(garment.photo.cutoutPath).toMatch(new RegExp(`^garments/${garment.id}/[^/]+/cutout.webp$`));
    expect(readFileSync(docs(garment.photo.originalPath), 'utf8')).toBe('first-o');
    expect(readdirSync(cache())).toEqual([]);
    expect(await storage.getGarment(garment.id)).toEqual(garment);
    expect(await storage.listGarments()).toEqual([garment]);
  });

  it.each([
    ['a file is missing', { photo: { ...({} as NewGarment['photo']), originalUri: 'file:///nope' } }],
    ['the garment is refused', { warmth: 9 as 5 }],
    ['the photo is refused', { photo: { width: 0 } as NewGarment['photo'] }],
  ])('leaves nothing behind but the cache files when %s', async (_, { photo, ...details }: Partial<NewGarment>) => {
    const input = makeInput();
    const bad = { ...input, ...details, photo: { ...input.photo, ...photo } };
    await expect(storage.addGarment(bad)).rejects.toThrow();
    expect(folders()).toEqual([]);
    await storage.listGarments();
    expect(sql('SELECT id FROM garments')).toEqual([]);
    await expect(storage.addGarment(input)).resolves.toBeDefined();
  });
});

describe('updateGarment', () => {
  it('changes only the given fields', async () => {
    const garment = await storage.addGarment(makeInput({ note: 'old' }));
    const patch = { category: 'pants' as const, note: '', rainOk: true, seasons: ['winter' as const], colors: [] };
    expect(await storage.updateGarment(garment.id, patch)).toBe(true);
    expect(await storage.getGarment(garment.id)).toEqual({
      ...garment, ...patch, updatedAt: expect.any(Number),
    });
    expect(await storage.updateGarment('unknown', patch)).toBe(false);
  });
});

describe('replacePhoto', () => {
  it('stores the new photo in a new folder and removes the old one', async () => {
    const { id, photo } = await storage.addGarment(makeInput());
    expect(await storage.replacePhoto(id, { ...makePhoto('second'), format: 'png' })).toBe(true);
    const next = (await storage.getGarment(id))?.photo;
    expect(next?.cutoutPath).not.toBe(photo.cutoutPath);
    expect(readFileSync(docs(next?.cutoutPath ?? ''), 'utf8')).toBe('second-c');
    expect(folders(id)).toHaveLength(1);
    expect(readdirSync(cache())).toEqual([]);
  });

  it('keeps the old photo when saving the new one fails', async () => {
    const garment = await storage.addGarment(makeInput());
    await expect(storage.replacePhoto(garment.id, { ...makePhoto(), height: 0 })).rejects.toThrow('CHECK');
    expect(await storage.getGarment(garment.id)).toEqual(garment);
    expect(existsSync(docs(garment.photo.cutoutPath))).toBe(true);
    expect(folders(garment.id)).toHaveLength(1);
  });

  it('does nothing for a garment that is gone', async () => {
    expect(await storage.replacePhoto('unknown', makePhoto())).toBe(false);
    expect(folders()).toEqual([]);
    expect(readdirSync(cache())).toHaveLength(3);
  });
});

describe('deleteGarment', () => {
  it('hides the garment, removes its files and keeps the row for sync', async () => {
    const garment = await storage.addGarment(makeInput());
    const other = await storage.addGarment(makeInput());
    for (const id of [garment.id, garment.id, '', '..']) await storage.deleteGarment(id);
    expect(await storage.getGarment(garment.id)).toBeNull();
    expect(await storage.listGarments()).toEqual([other]);
    expect(await storage.updateGarment(garment.id, { name: 'x' })).toBe(false);
    expect(folders()).toEqual([other.id]);
    expect(sql('SELECT id FROM garments WHERE deleted_at IS NOT NULL')).toEqual([{ id: garment.id }]);
    expect(sql('SELECT id FROM garment_photos WHERE deleted_at IS NOT NULL')).toHaveLength(1);
  });
});

describe('listGarments', () => {
  it('filters, and puts the newest first', async () => {
    const now = jest.spyOn(Date, 'now');
    const add = (time: number, overrides: Partial<NewGarment>) => {
      now.mockReturnValue(time);
      return storage.addGarment(makeInput(overrides));
    };
    await add(1, { name: 'Żółty tee', seasons: ['summer'] });
    await add(3, { name: 'Parka', category: 'jacket', seasons: ['winter'], status: 'laundry' });
    await add(2, { name: 'Old', status: 'archived', seasons: [], note: 'from 100% wool' });
    const names = async (filter?: Parameters<Storage['listGarments']>[0]) =>
      (await storage.listGarments(filter)).map((g) => g.name);

    expect(await names()).toEqual(['Parka', 'Żółty tee']);
    expect(await names({ statuses: [], seasons: [], search: ' ' })).toEqual(['Parka', 'Żółty tee']);
    expect(await names({ statuses: ['archived', 'laundry'] })).toEqual(['Parka', 'Old']);
    expect(await names({ category: 'tshirt' })).toEqual(['Żółty tee']);
    expect(await names({ seasons: ['summer', 'spring'] })).toEqual(['Żółty tee']);
    expect(await names({ search: 'TEE zolty' })).toEqual(['Żółty tee']);
    expect(await names({ search: 'jacket' })).toEqual(['Parka']);
    expect(await names({ search: '%' })).toEqual([]);
    expect(await names({ search: '100%', statuses: ['archived'] })).toEqual(['Old']);
  });

  it('survives damaged values', async () => {
    const good = await storage.addGarment(makeInput());
    const bad = await storage.addGarment(makeInput());
    sql(`UPDATE garments SET category = 'cape', pattern = 'dots', seasons = '["winter", "monsoon", 3]',
      colors = '[null, {"hex": "red", "share": 1}, {"hex": "#AABBCC", "share": 0.5}]' WHERE id = '${bad.id}'`);
    const garments = await storage.listGarments();
    expect(garments).toContainEqual(good);
    expect(garments.find((g) => g.id === bad.id)).toMatchObject({
      category: 'tshirt', pattern: 'solid', seasons: ['spring', 'summer', 'autumn', 'winter'],
      colors: [{ hex: '#AABBCC', share: 0.5 }],
    });
    sql(`UPDATE garments SET category = 'pants', seasons = '{}', colors = 'null' WHERE id = '${bad.id}'`);
    expect(await storage.getGarment(bad.id)).toMatchObject({ seasons: [], colors: [] });
  });
});

it('counts per category with the same filter as the list', async () => {
  const { countGarments } = require('./store') as typeof import('./store');
  for (const status of ['available', 'laundry', 'archived'] as const) {
    await storage.addGarment(makeInput({ status, seasons: ['summer'] }));
  }
  await storage.addGarment(makeInput({ category: 'beanie', seasons: ['winter'] }));
  const gone = await storage.addGarment(makeInput({ category: 'hat' }));
  await storage.deleteGarment(gone.id);
  expect(await countGarments()).toMatchObject({ tshirt: 2, beanie: 1, hat: 0, shoes: 0 });
  expect(await countGarments({ statuses: ['archived'] })).toMatchObject({ tshirt: 1, beanie: 0 });
  expect(await countGarments({ seasons: ['winter'] })).toMatchObject({ tshirt: 2, beanie: 1 });
  expect(await countGarments({ seasons: ['summer'] })).toMatchObject({ tshirt: 2, beanie: 0 });
  // A category this version does not know is shown, and counted, as a T-shirt.
  sql("UPDATE garments SET category = 'cape' WHERE category = 'beanie'");
  expect(await countGarments()).toMatchObject({ tshirt: 3, beanie: 0 });
  expect(await countGarments({ seasons: ['winter'] })).toMatchObject({ tshirt: 3, beanie: 0 });
});

it('counts missing photo files, also of archived garments', async () => {
  const { photo } = await storage.addGarment(makeInput({ status: 'archived' }));
  expect(await storage.getMissingPhotoCount()).toBe(0);
  rmSync(docs(photo.thumbnailPath));
  expect(await storage.getMissingPhotoCount()).toBe(1);
});

it('tells listeners about real changes only, until they unsubscribe', async () => {
  const listener = jest.fn();
  const unsubscribe = storage.subscribe(listener);
  const { id } = await storage.addGarment(makeInput());
  await storage.updateGarment(id, { name: 'x' });
  await storage.replacePhoto(id, makePhoto());
  await storage.updateGarment('unknown', { name: 'x' });
  await storage.deleteGarment('unknown');
  expect(listener).toHaveBeenCalledTimes(3);
  unsubscribe();
  await storage.deleteGarment(id);
  expect(listener).toHaveBeenCalledTimes(3);
});

it('makes every change newer than what it changes, also after the clock was set back', async () => {
  const { id } = await storage.addGarment(makeInput());
  const db = await (require('@/db/db') as typeof import('@/db/db')).getDb();
  await db.execAsync('UPDATE garments SET updated_at = 9000000000000; UPDATE garment_photos SET updated_at = 9000000000000');
  await storage.updateGarment(id, { note: 'x' });
  await storage.deleteGarment(id);
  expect(sql('SELECT updated_at, deleted_at FROM garments UNION ALL SELECT updated_at, deleted_at FROM garment_photos')).toEqual([
    { updated_at: 9000000000002, deleted_at: 9000000000002 },
    { updated_at: 9000000000001, deleted_at: 9000000000001 },
  ]);
});

describe('sweepOrphans', () => {
  const makeFolder = (ageHours: number, ...path: string[]) => {
    mkdirSync(docs('garments', ...path), { recursive: true });
    const time = new Date(Date.now() - ageHours * 3_600_000);
    utimesSync(docs('garments', ...path), time, time);
  };

  it('removes old folders of deleted garments, and keeps folders without a row', async () => {
    const [kept, old, recent] = [
      await storage.addGarment(makeInput()),
      await storage.addGarment(makeInput()),
      await storage.addGarment(makeInput()),
    ];
    await storage.deleteGarment(old.id);
    await storage.deleteGarment(recent.id);
    makeFolder(48, kept.id);
    makeFolder(25, old.id);
    makeFolder(23, recent.id);
    makeFolder(48, 'unknown');
    await storage.sweepOrphans();
    expect(folders().sort()).toEqual([kept.id, recent.id, 'unknown'].sort());
    expect(existsSync(docs(kept.photo.cutoutPath))).toBe(true);
  });

  it('removes old photo folders of a live garment, except the current one', async () => {
    const { id, photo } = await storage.addGarment(makeInput());
    const replacedId = photo.cutoutPath.split('/')[2] ?? '';
    await storage.replacePhoto(id, makePhoto('second'));
    const [currentId = ''] = folders(id);
    // As if the app stopped right after the new photo was saved, or before that.
    makeFolder(48, id, replacedId);
    makeFolder(48, id, 'never-saved');
    makeFolder(48, id, currentId);
    makeFolder(1, id, 'recent');
    await storage.sweepOrphans();
    expect(folders(id).sort()).toEqual([currentId, 'recent'].sort());
    expect(await storage.getMissingPhotoCount()).toBe(0);
  });

  it('keeps older photos while the current one is still arriving from the cloud', async () => {
    const { id, photo } = await storage.addGarment(makeInput());
    const photoId = photo.cutoutPath.split('/')[2] ?? '';
    const db = await (require('@/db/db') as typeof import('@/db/db')).getDb();
    const { markPhoto } = require('./marks') as typeof import('./marks');
    makeFolder(48, id, 'older');
    rmSync(docs(photo.cutoutPath));
    await markPhoto(db, photoId, 'arriving');
    await storage.sweepOrphans();
    expect(folders(id).sort()).toEqual([photoId, 'older'].sort());
    expect(await storage.getMissingPhotoCount()).toBe(0);
    await markPhoto(db, photoId, null);
    await storage.sweepOrphans();
    expect(folders(id)).toEqual([photoId]);
    expect(await storage.getMissingPhotoCount()).toBe(1);
  });

  it('deletes the files of the old cutout lab, and nothing else', async () => {
    const { photo } = await storage.addGarment(makeInput());
    for (const dir of ['lab/a', 'laboratory', 'garments/unknown/lab']) mkdirSync(docs(dir), { recursive: true });
    writeFileSync(docs('lab/a/cutout.webp'), 'x');
    await storage.sweepOrphans();
    await storage.sweepOrphans();
    expect(['lab', 'laboratory', 'garments/unknown/lab', photo.cutoutPath, 'oevfits.db'].map((path) => existsSync(docs(path))))
      .toEqual([false, true, true, true, true]);
  });

  it('keeps the files of the lab when the database cannot be opened', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mkdirSync(docs('lab/a'), { recursive: true });
    writeFileSync(docs('oevfits.db'), 'this is not a database, and it is long enough to be read');
    await storage.sweepOrphans();
    expect(existsSync(docs('lab/a'))).toBe(true);
  });

  it('never throws', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mkdirSync(docs('garments'));
    writeFileSync(docs('oevfits.db'), 'this is not a database, and it is long enough to be read');
    await expect(storage.sweepOrphans()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });
});

describe('exportBackup', () => {
  it('zips the manifest with all photos and cleans up', async () => {
    const first = await storage.addGarment(makeInput({ status: 'archived' }));
    const second = await storage.addGarment(makeInput());
    rmSync(docs(second.photo.originalPath));
    mockZip.mockImplementation(async (uri: string, name: string) => {
      const dir = uri.replace('file://', '');
      const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
      expect(manifest).toMatchObject({ appVersion: '9.8.7', missingPhotos: [second.photo.originalPath] });
      expect(manifest.garments).toHaveLength(2);
      expect(manifest.garments).toContainEqual(first);
      expect(readFileSync(join(dir, first.photo.cutoutPath), 'utf8')).toBe('first-c');
      expect(existsSync(join(dir, second.photo.thumbnailPath))).toBe(true);
      return { uri: `file:///${name}.zip`, bytes: 42 };
    });

    const results = await Promise.all([storage.exportBackup(), storage.exportBackup()]);

    expect(mockZip).toHaveBeenCalledTimes(1);
    expect(results[0]).toEqual({ uri: expect.stringMatching(/oevfits-backup-\d{4}-\d\d-\d\d/), bytes: 42, garments: 2, missingPhotos: 1 });
    expect(readdirSync(cache())).toEqual([]);
    expect(existsSync(docs(first.photo.cutoutPath))).toBe(true);
  });

  it('removes the folder when zipping fails, and can run again', async () => {
    mkdirSync(cache('backup/leftover'), { recursive: true });
    mockZip.mockRejectedValueOnce(new Error('disk full')).mockResolvedValueOnce({ uri: 'x', bytes: 1 });
    await expect(storage.exportBackup()).rejects.toThrow('disk full');
    expect(readdirSync(cache())).toEqual([]);
    await expect(storage.exportBackup()).resolves.toEqual({ uri: 'x', bytes: 1, garments: 0, missingPhotos: 0 });
  });
});
