/** Test helpers only. Never import this from app code. */
import type { SqlDb } from '@oevfits/core/db/sql';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createFakeFileSystem, createNodeDb } from '@/db/testing';

import { NetworkError, type Answer, type FakeCloud } from './cloud';

/** What is left of a phone when its app is closed. */
export class Phone {
  readonly root = fs.mkdtempSync(join(tmpdir(), 'phone-'));
  readonly keychain = new Map<string, string>();
  /** What the app keeps in expo-sqlite/kv-store. */
  readonly settings = new Map<string, string>();
  /** How far its clock is ahead, in ms. */
  skew = 0;
  isOnline = true;
  freeBytes = 1e10;
  /** The app dies before or after this many calls of the database, the files or the network. */
  fuse = Infinity;
  isDead = false;
  onNetwork: ((state: { isConnected: boolean }) => void)[] = [];
  private close: (() => Promise<void>) | null = null;

  constructor(readonly cloud: FakeCloud) {
    fs.mkdirSync(join(this.root, 'Documents'));
    fs.mkdirSync(join(this.root, 'Caches'));
  }

  /** Every call to the outside goes through here, so that the app can die around any of them. */
  async step<T>(task: () => T | Promise<T>): Promise<T> {
    this.burn();
    const result = await task();
    this.burn();
    return result;
  }

  private burn(): void {
    this.fuse -= 1;
    if (this.fuse <= 0) this.isDead = true;
    if (this.isDead) throw new Error('The app was killed');
  }

  /** The app has ended. What was not committed is gone. */
  async end(): Promise<void> {
    this.isDead = true;
    // Whatever it was still doing ends with it.
    for (let turn = 0; turn < 50; turn += 1) await new Promise((resolve) => setTimeout(resolve, 0));
    // It is closed already when the app died while opening it.
    await this.close?.().catch(() => {});
    this.close = null;
    this.onNetwork = [];
    this.isDead = false;
    this.fuse = Infinity;
  }

  openDb(name: string): SqlDb & { closeAsync(): Promise<void> } {
    const db = createNodeDb(join(this.root, 'Documents', name));
    this.close = () => db.closeAsync();
    return {
      execAsync: (sql) => this.step(() => db.execAsync(sql)),
      runAsync: (sql, params) => this.step(() => db.runAsync(sql, params)),
      getFirstAsync: (sql, params) => this.step(() => db.getFirstAsync(sql, params)),
      getAllAsync: (sql, params) => this.step(() => db.getAllAsync(sql, params)),
      closeAsync: () => db.closeAsync(),
    };
  }

  send(method: string, url: string, headers: Record<string, string>, body: string): Promise<Answer> {
    return this.step(() => {
      if (!this.isOnline) throw new NetworkError('Network request failed');
      const lower = Object.fromEntries(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
      return this.cloud.send({ method, url, headers: lower, body });
    });
  }
}

/** The modules that sync uses, for whichever phone is `current`. Pass them to jest.mock. */
export function createPhoneModules(current: { phone: Phone }) {
  const root = { get current() { return current.phone.root; }, set current(_) {} };
  const base = createFakeFileSystem(root);

  class File extends base.File {
    async upload(url: string, options: { headers: Record<string, string>; sessionType: string }): Promise<Answer> {
      if (options.sessionType !== 'foreground') throw new Error('A background session may hang for days');
      const { phone } = current;
      return phone.step(() => phone.send('POST', url, options.headers, fs.readFileSync(this.path, 'latin1')));
    }
    async text(): Promise<string> {
      return fs.readFileSync(this.path, 'utf8');
    }
    async move(to: InstanceType<typeof base.File>) {
      await current.phone.step(() => super.move(to));
    }
    static async downloadFileAsync(url: string, target: File, options: { headers: Record<string, string> }) {
      const { status, body } = await current.phone.send('GET', url, options.headers, '');
      if (status >= 300) throw new Error(`Unable to download a file: response has status ${status}`);
      await current.phone.step(() => fs.writeFileSync(target.path, body, 'latin1'));
      return target;
    }
  }

  function copyToCache(uri: string, name: string) {
    const target = join(current.phone.root, 'Caches', name);
    fs.cpSync(uri.replace('file://', ''), target, { recursive: true });
    return { uri: `file://${target}`, bytes: 1 };
  }

  return {
    fileSystem: {
      ...base,
      File,
      UploadType: { BINARY_CONTENT: 0, MULTIPART: 1 },
      Paths: {
        get document() { return base.Paths.document; },
        get cache() { return base.Paths.cache; },
        get availableDiskSpace() { return current.phone.freeBytes; },
      },
    },
    /** A "zip" is a copy of the folder. */
    zip: {
      zipDirectory: async (uri: string, name: string) => copyToCache(uri, `${name}.zip`),
      unzip: async (uri: string, name: string) => copyToCache(uri, name),
    },
    sqlite: { openDatabaseAsync: async (name: string) => current.phone.openDb(name) },
    /** Stays with the phone that the app was opened on, as auth-js also works between two steps. */
    get secureStore() {
      const { keychain } = current.phone;
      return {
        AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 2,
        getItemAsync: async (key: string) => keychain.get(key) ?? null,
        setItemAsync: async (key: string, value: string) => void keychain.set(key, value),
        deleteItemAsync: async (key: string) => void keychain.delete(key),
      };
    },
    network: {
      getNetworkStateAsync: async () => ({ isConnected: current.phone.isOnline }),
      addNetworkStateListener: (listener: (state: { isConnected: boolean }) => void) => {
        current.phone.onNetwork.push(listener);
        return { remove() {} };
      },
    },
    /** Stands in for the global fetch. */
    async fetch(input: string | URL | Request, init: RequestInit = {}): Promise<Response> {
      const headers = Object.fromEntries(new Headers(init.headers).entries());
      const { status, body } = await current.phone.send(init.method ?? 'GET', String(input), headers, String(init.body ?? ''));
      return new Response(body === '' ? null : body, { status });
    },
  };
}
