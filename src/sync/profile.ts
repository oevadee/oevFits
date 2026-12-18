import Storage from 'expo-sqlite/kv-store';

import { isLock, setLocksFromCloud, getLocks } from '@/outfits/lock/store';
import { getOutfitCount, isOutfitCount, setOutfitCount } from '@/outfits/today/count';
import { isProfileDirty, markProfileSynced, profileUpdatedAt } from '@/profile/changes';

import type { CloudRow } from './rows';
import type { Run } from './run';

/** The account's one row. Settings this app does not know yet are kept as the cloud had them. */
const ROW_KEY = 'profile.row';
const ID = 'me';
const COLUMNS = [
  'id', 'created_at', 'updated_at', 'deleted_at', 'display_name', 'outfit_count', 'locked', 'categories',
  'occasions_enabled',
] as const;

function storedRow(): CloudRow {
  try {
    const value: unknown = JSON.parse(Storage.getItemSync(ROW_KEY) ?? '{}');
    return typeof value === 'object' && value !== null ? (value as CloudRow) : {};
  } catch {
    return {};
  }
}

function storeRow(row: CloudRow): void {
  try {
    Storage.setItemSync(ROW_KEY, JSON.stringify(Object.fromEntries(COLUMNS.map((column) => [column, row[column] ?? null]))));
  } catch (error) {
    console.warn('Could not save the profile', error);
  }
}

/** After another account came to this phone, what the cloud has wins. */
export function forgetProfile(): void {
  try {
    Storage.setItemSync(ROW_KEY, '{}');
  } catch {
    // Nothing to forget.
  }
  markProfileSynced(0);
}

function apply(row: CloudRow): void {
  if (isOutfitCount(row.outfit_count)) setOutfitCount(row.outfit_count, { fromCloud: true });
  if (Array.isArray(row.locked)) setLocksFromCloud(row.locked.filter(isLock));
  storeRow(row);
  markProfileSynced(Number(row.updated_at));
}

function toRow(updatedAt: number): CloudRow {
  const stored = storedRow();
  return {
    id: ID,
    created_at: typeof stored.created_at === 'number' ? stored.created_at : updatedAt,
    updated_at: updatedAt,
    deleted_at: null,
    display_name: typeof stored.display_name === 'string' ? stored.display_name : '',
    outfit_count: getOutfitCount(),
    locked: getLocks().map(({ id, slot }) => ({ id, slot })),
    categories: Array.isArray(stored.categories) ? stored.categories : null,
    occasions_enabled: stored.occasions_enabled === true,
  };
}

/**
 * The newest version wins, as for every other row: the cloud's when it changed later on another phone,
 * this phone's when it changed here since. A new account gets the settings of this phone.
 */
export async function syncProfile(run: Run): Promise<void> {
  run.checkpoint();
  const [cloud] = await run.cloud.fetchAfter('profiles', 0, 1);
  const updatedAt = profileUpdatedAt();
  if (cloud && Number(cloud.updated_at) > updatedAt) {
    apply(cloud);
    return;
  }
  if (cloud && !isProfileDirty()) return;
  run.checkpoint();
  const row = toRow(Math.max(updatedAt, 1));
  await run.cloud.upsert('profiles', [row]);
  storeRow(row);
  // A change while this was on its way goes next time.
  if (profileUpdatedAt() <= Number(row.updated_at)) markProfileSynced(Number(row.updated_at));
}
