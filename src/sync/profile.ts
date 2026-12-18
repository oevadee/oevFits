import Storage from 'expo-sqlite/kv-store';

import { isLock, setLocksFromCloud, getLocks } from '@/outfits/lock/store';
import { getOutfitCount, isOutfitCount, setOutfitCount } from '@/outfits/today/count';
import { categoriesFrom, getChosenCategories, setCategories } from '@/profile/categories';
import { isProfileDirty, markProfileSynced, profileUpdatedAt } from '@/profile/changes';
import { getDisplayName, setDisplayName } from '@/profile/name';
import { getOccasionsEnabled, setOccasionsEnabled } from '@/profile/occasions';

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
  setCategories(null, { fromCloud: true });
  setDisplayName('', { fromCloud: true });
  setOccasionsEnabled(false, { fromCloud: true });
  markProfileSynced(0);
}

function apply(row: CloudRow): void {
  if (isOutfitCount(row.outfit_count)) setOutfitCount(row.outfit_count, { fromCloud: true });
  if (Array.isArray(row.locked)) setLocksFromCloud(row.locked.filter(isLock));
  if (typeof row.display_name === 'string') setDisplayName(row.display_name, { fromCloud: true });
  setCategories(categoriesFrom(row.categories), { fromCloud: true });
  setOccasionsEnabled(row.occasions_enabled === true, { fromCloud: true });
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
    display_name: getDisplayName(),
    outfit_count: getOutfitCount(),
    locked: getLocks().map(({ id, slot }) => ({ id, slot })),
    categories: mergeCategories(stored.categories),
    occasions_enabled: getOccasionsEnabled(),
  };
}

/**
 * The chosen categories, plus any that a newer build of the app switched on and this one does not
 * know, so that they stay on.
 */
function mergeCategories(stored: unknown): string[] | null {
  const chosen = getChosenCategories();
  if (chosen === null) return null;
  const unknown = Array.isArray(stored) ? stored.filter((value): value is string => typeof value === 'string') : [];
  const known = categoriesFrom(unknown) ?? [];
  return [...chosen, ...unknown.filter((value) => !known.includes(value as never))];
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
