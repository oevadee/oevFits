/** Test helpers only. Never import this from app code. */
import { defaultDetails } from '@oevfits/core/wardrobe/categories';
import type { NewGarment } from '@oevfits/core/wardrobe/types';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Run } from '../run';
import type { Phone } from './phone';

export const URL_AND_KEY = ['https://test.supabase.co', 'key'] as const;
const FILES = ['cutout', 'thumbnail', 'original'] as const;

/** Starts the app on a phone, with modules of its own. The mocks of the test must point to that phone. */
export function openApp(phone: Phone) {
  jest.resetModules();
  const wardrobe = require('@/wardrobe/storage') as typeof import('@/wardrobe/storage');
  const outfits = require('@/outfits/storage') as typeof import('@/outfits/storage');
  const ratings = require('@/ratings/storage') as typeof import('@/ratings/storage');
  const { getDb } = require('@/db/db') as typeof import('@/db/db');
  const { CloudError, createCloud } = require('../cloud') as typeof import('../cloud');
  const { runSync } = require('../run') as typeof import('../run');
  const { adoptAccount } = require('../state') as typeof import('../state');
  const cloud = createCloud(...URL_AND_KEY);

  const rows = async (sql: string) => (await getDb()).getAllAsync<Record<string, unknown>>(sql, []);

  async function sync(checkpoint: () => void = () => {}): Promise<Run> {
    const db = await getDb();
    const user = await cloud.getUser();
    if (!(await adoptAccount(db, cloud, user))) throw new Error('another account');
    const run: Run = {
      db, cloud, user, isFull: false, changed: new Set(), checkpoint, report: async () => {}, notify: () => run.changed.clear(),
    };
    await runSync(run);
    return run;
  }

  return {
    phone, wardrobe, outfits, ratings, cloud, CloudError, rows, sync,
    signIn: async (email = 'me@example.com') => {
      const user = await cloud.signIn(email, 'secret');
      if (user === 'wrong-password') throw new Error(user);
      return adoptAccount(await getDb(), cloud, user);
    },
    /** A new photo in the cache. Its files say `label`. */
    photo: (label: string): NewGarment['photo'] => {
      const uri = (name: string) => {
        const path = join(phone.root, 'Caches', `${label}-${name}`);
        writeFileSync(path, `${label} ${name}`);
        return `file://${path}`;
      };
      return {
        cutoutUri: uri('cutout'), thumbnailUri: uri('thumbnail'), originalUri: uri('original'),
        format: 'webp', width: 900, height: 1200,
      };
    },
    add(label: string) {
      return wardrobe.addGarment({ ...defaultDetails('tshirt'), name: label, photo: this.photo(label) });
    },
    /** What the three files of a photo say. Null for one that is missing. */
    read: (photo: { cutoutPath: string; thumbnailPath: string; originalPath: string }) =>
      FILES.map((name) => {
        try {
          return readFileSync(join(phone.root, 'Documents', photo[`${name}Path`]), 'utf8').replace(` ${name}`, '');
        } catch {
          return null;
        }
      }),
    waiting: () => rows('SELECT kind, row_id FROM outbox'),
    all: () => wardrobe.listGarments({ statuses: ['available', 'laundry', 'archived'] }),
  };
}

export type App = ReturnType<typeof openApp>;

const TABLES = ['garments', 'garment_photos', 'outfits', 'outfit_items', 'wears', 'ratings'];

/** Everything that two phones should agree on. Stand-ins are a matter of each phone. */
export async function dump(app: App): Promise<Record<string, unknown[]>> {
  const result: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    const where = table === 'garment_photos' ? "WHERE id NOT LIKE 'standin-%'" : '';
    result[table] = await app.rows(`SELECT * FROM ${table} ${where} ORDER BY 1, 2`);
  }
  return result;
}
