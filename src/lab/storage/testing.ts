/** Test helpers only. Never import this from app code. */
import { DatabaseSync } from 'node:sqlite';

import type { LabItem } from '../types';
import type { SqlDb } from './sql';

/** Runs the app's SQL against Node's built-in SQLite. */
export function createNodeDb(path = ':memory:'): SqlDb & { closeAsync(): Promise<void> } {
  const db = new DatabaseSync(path);
  return {
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }),
    getFirstAsync: async <T>(sql: string, params: (string | number | null)[]) =>
      (db.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T>(sql: string, params: (string | number | null)[]) =>
      db.prepare(sql).all(...params) as T[],
    closeAsync: async () => db.close(),
  };
}

export function makeItem(overrides: Partial<LabItem> = {}): LabItem {
  const id = overrides.id ?? 'a';
  return {
    id,
    createdAt: 1_000,
    scenario: 'plain',
    verdict: 'keep',
    note: '',
    format: 'webp',
    cutoutPath: `lab/${id}/cutout.webp`,
    thumbnailPath: `lab/${id}/thumbnail.png`,
    originalPath: `lab/${id}/original.jpg`,
    width: 900,
    height: 1200,
    pngBytes: 204_800,
    webpBytes: 51_200,
    webpKeptAlpha: true,
    instanceCount: 1,
    analyzeMs: 320.4,
    renderMs: 80.6,
    ...overrides,
  };
}
