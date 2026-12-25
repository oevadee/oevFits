/** Test helpers only. Never import this from app code. */
import type { SqlDb, SqlValue } from '@oevfits/core/db/sql';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';


/** Runs the app's SQL against Node's built-in SQLite. */
export function createNodeDb(path = ':memory:'): SqlDb & { closeAsync(): Promise<void> } {
  const db = new DatabaseSync(path);
  return {
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }),
    getFirstAsync: async <T>(sql: string, params: SqlValue[]) =>
      (db.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T>(sql: string, params: SqlValue[]) =>
      db.prepare(sql).all(...params) as T[],
    closeAsync: async () => db.close(),
  };
}

/**
 * Stands in for expo-file-system with real files below `root.current`, and the native rules:
 * copying onto an existing file and deleting a missing one both throw.
 */
export function createFakeFileSystem(root: { current: string }) {
  class Entry {
    uri: string;
    constructor(...parts: (string | Entry)[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri).replace(/\/+$/, '')).join('/');
    }
    get path() {
      return this.uri.replace('file://', '');
    }
    get name() {
      return this.path.split('/').pop() ?? '';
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
    async move(to: Entry) {
      if (to.exists) throw new Error(`${to.path} already exists`);
      fs.renameSync(this.path, to.path);
      this.uri = to.uri;
    }
    async write(content: string) {
      fs.writeFileSync(this.path, content);
    }
  }
  class Directory extends Entry {
    create(options: { intermediates?: boolean; idempotent?: boolean } = {}) {
      if (this.exists && !options.idempotent) throw new Error(`${this.path} already exists`);
      fs.mkdirSync(this.path, { recursive: options.intermediates });
    }
    list(): Entry[] {
      return fs
        .readdirSync(this.path, { withFileTypes: true })
        .map((entry) => new (entry.isDirectory() ? Directory : File)(this, entry.name));
    }
    info() {
      const { mtimeMs } = fs.statSync(this.path);
      return { exists: true, modificationTime: mtimeMs, creationTime: mtimeMs };
    }
  }
  return {
    File,
    Directory,
    Paths: {
      get document() {
        return new Directory(`file://${root.current}/Documents`);
      },
      get cache() {
        return new Directory(`file://${root.current}/Caches`);
      },
    },
  };
}
