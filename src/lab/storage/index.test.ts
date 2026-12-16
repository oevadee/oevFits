import { act, renderHook, waitFor } from '@testing-library/react-native';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { NewLabItem } from '../types';

const mockRoot = { current: '' };
const mockOpen = jest.fn();

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: (name: string) => mockOpen(name) }));

// Real files in a temp folder, with the same rules as the native module:
// copying onto an existing file and deleting a missing one both throw.
jest.mock('expo-file-system', () => {
  const fs = jest.requireActual<typeof import('node:fs')>('node:fs');
  class Entry {
    uri: string;
    constructor(...parts: (string | Entry)[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri).replace(/\/+$/, '')).join('/');
    }
    get path() {
      return this.uri.replace('file://', '');
    }
    get exists() {
      return fs.existsSync(this.path);
    }
    delete() {
      fs.rmSync(this.path, { recursive: true });
    }
  }
  class File extends Entry {
    async copy(to: Entry) {
      fs.copyFileSync(this.path, to.path, fs.constants.COPYFILE_EXCL);
    }
  }
  class Directory extends Entry {
    create(options: { intermediates?: boolean }) {
      fs.mkdirSync(this.path, { recursive: options.intermediates });
    }
  }
  return {
    File,
    Directory,
    Paths: {
      get document() {
        return new Directory(`file://${mockRoot.current}/Documents`);
      },
      get cache() {
        return new Directory(`file://${mockRoot.current}/Caches`);
      },
    },
  };
});

type Storage = typeof import('./index');
let temp: string;
let storage: Storage;

/** A fresh module registry stands in for a new run of the app. */
function launchApp(): Storage {
  let loaded!: Storage;
  jest.isolateModules(() => {
    loaded = require('./index') as Storage;
  });
  return loaded;
}

function makeInput(overrides: Partial<NewLabItem> = {}): NewLabItem {
  const cache = join(mockRoot.current, 'Caches');
  for (const name of ['c.webp', 't.png', 'o.jpg']) writeFileSync(join(cache, name), name);
  return {
    scenario: 'black', verdict: 'keep', note: '', format: 'webp', width: 1, height: 2,
    pngBytes: 3, webpBytes: 2, webpKeptAlpha: true, instanceCount: 1, analyzeMs: 4, renderMs: 5,
    cutoutUri: `file://${cache}/c.webp`,
    thumbnailUri: `file://${cache}/t.png`,
    originalUri: `file://${cache}/o.jpg`,
    ...overrides,
  };
}
const labFolders = () => {
  const lab = join(mockRoot.current, 'Documents/lab');
  return existsSync(lab) ? readdirSync(lab) : [];
};

beforeEach(() => {
  temp = mkdtempSync(join(tmpdir(), 'lab-'));
  mockRoot.current = join(temp, 'A');
  mkdirSync(join(mockRoot.current, 'Documents'), { recursive: true });
  mkdirSync(join(mockRoot.current, 'Caches'));
  mockOpen.mockReset().mockImplementation(async (name: string) => {
    const { createNodeDb } = jest.requireActual<typeof import('./testing')>('./testing');
    return createNodeDb(join(mockRoot.current, 'Documents', name));
  });
  storage = launchApp();
});
afterEach(() => {
  jest.restoreAllMocks();
  rmSync(temp, { recursive: true, force: true });
});

it('moves the files, stores relative paths and lists the item', async () => {
  const item = await storage.addLabItem(makeInput());
  expect(item.cutoutPath).toBe(`lab/${item.id}/cutout.webp`);
  expect(readFileSync(storage.resolveUri(item.cutoutPath).replace('file://', ''), 'utf8')).toBe('c.webp');
  expect(readdirSync(join(mockRoot.current, 'Caches'))).toEqual([]);
  expect(await storage.listLabItems()).toEqual([item]);
  expect(await storage.getLabItem(item.id)).toEqual(item);
  expect(item).not.toHaveProperty('cutoutUri');
});

it('never deletes a source outside the cache', async () => {
  const photo = join(temp, 'photo.jpg');
  writeFileSync(photo, 'mine');
  await storage.addLabItem(makeInput({ originalUri: `file://${photo}` }));
  expect(existsSync(photo)).toBe(true);
});

it('cleans up and adds no row when a file is missing', async () => {
  await expect(storage.addLabItem(makeInput({ originalUri: 'file:///nope.jpg' }))).rejects.toThrow();
  expect(labFolders()).toEqual([]);
  expect(await storage.listLabItems()).toEqual([]);
});

it('cleans up but keeps the cache files when the insert fails', async () => {
  const input = makeInput();
  // NOT NULL makes SQLite itself refuse the row.
  await expect(storage.addLabItem({ ...input, note: null as unknown as string })).rejects.toThrow('NOT NULL');
  expect(labFolders()).toEqual([]);
  await expect(storage.addLabItem(input)).resolves.toBeDefined();
});

it('deletes the row and files, also when the files are already gone', async () => {
  const first = await storage.addLabItem(makeInput());
  const second = await storage.addLabItem(makeInput());
  await storage.deleteLabItem(first.id);
  expect(labFolders()).toEqual([second.id]);
  rmSync(join(mockRoot.current, 'Documents/lab', second.id), { recursive: true });
  await storage.deleteLabItem(second.id);
  expect(await storage.listLabItems()).toEqual([]);
});

it('leaves other items alone when asked to delete an unknown id', async () => {
  const item = await storage.addLabItem(makeInput());
  for (const id of ['', '..', 'unknown']) await storage.deleteLabItem(id);
  expect(labFolders()).toEqual([item.id]);
});

it('tells listeners about real changes only, until they unsubscribe', async () => {
  const listener = jest.fn();
  const unsubscribe = storage.subscribe(listener);
  const { id } = await storage.addLabItem(makeInput());
  expect(await storage.updateLabItem(id, { verdict: 'fix' })).toBe(true);
  expect(await storage.updateLabItem('unknown', { verdict: 'fix' })).toBe(false);
  expect(listener).toHaveBeenCalledTimes(2);
  unsubscribe();
  await storage.deleteLabItem(id);
  expect(listener).toHaveBeenCalledTimes(2);
});

it('opens the database once for simultaneous callers', async () => {
  await Promise.all([storage.listLabItems(), storage.recordLaunch(), storage.listLabItems()]);
  expect(mockOpen).toHaveBeenCalledTimes(1);
  expect(mockOpen).toHaveBeenCalledWith('oevfits.db');
});

it('tries again after the database failed to open', async () => {
  mockOpen.mockRejectedValueOnce(new Error('disk full'));
  await expect(storage.listLabItems()).rejects.toThrow('disk full');
  expect(await storage.listLabItems()).toEqual([]);
});

it('finds everything again after the app folder moved', async () => {
  await Promise.all([storage.recordLaunch(), storage.recordLaunch()]);
  const item = await storage.addLabItem(makeInput());

  const moved = join(temp, 'B');
  renameSync(mockRoot.current, moved);
  mockRoot.current = moved;
  storage = launchApp();
  await storage.recordLaunch();

  expect(storage.resolveUri(item.cutoutPath)).toContain('/B/Documents/lab/');
  expect(await storage.getSurvivalReport()).toMatchObject({
    launchCount: 2, containerMoves: 1, items: 1, missingFiles: 0,
  });
  rmSync(storage.resolveUri(item.thumbnailPath).replace('file://', ''));
  expect((await storage.getSurvivalReport()).missingFiles).toBe(1);
});

describe('useLabItems', () => {
  // The hook must share React with the renderer, so it uses the regular registry.
  const shared = () => jest.requireActual<Storage>('./index');

  it('loads, follows changes and reports errors', async () => {
    mockOpen.mockRejectedValueOnce(new Error('disk full'));
    const { result, unmount } = await renderHook(() => shared().useLabItems());
    await waitFor(() => expect(result.current).toEqual({ items: [], loading: false, error: 'disk full' }));

    await act(async () => {
      await shared().addLabItem(makeInput());
    });
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(result.current).toMatchObject({ loading: false, error: null });
    await unmount();
  });
});
