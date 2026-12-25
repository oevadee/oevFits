import type { Db } from '@oevfits/core/db/sql';

import { removeStoredDir } from '@/db/files';
import { PROFILE_KEY, removeKv } from '@/db/kv';
import { setLocksFromCloud } from '@/outfits/lock/store';
import { DEFAULT_OUTFIT_COUNT, setOutfitCount } from '@/outfits/today/count';
import { GARMENTS_DIR } from '@/wardrobe/storage/files';

import { forgetProfile } from './profile';

/** What refers to something comes before what it refers to. */
const TABLES = ['ratings', 'wears', 'outfit_items', 'outfits', 'garment_photos', 'garments', 'outbox', 'sync_state'];

/**
 * Takes everything of the account off this phone: clothes, photos, outfits, ratings, what sync knew,
 * and the settings that belong to the account. What belongs to the phone stays: its copy of the
 * theme, the place for the weather, reminders.
 */
export async function erasePhone(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    for (const table of TABLES) await tx.runAsync(`DELETE FROM ${table}`, []);
  });
  removeStoredDir(GARMENTS_DIR);
  setLocksFromCloud([]);
  setOutfitCount(DEFAULT_OUTFIT_COUNT, { fromCloud: true });
  forgetProfile();
  removeKv(PROFILE_KEY);
}
