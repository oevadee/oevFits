import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { OCCASIONS, type Category, type Occasion, type Slot } from '@oevfits/core/wardrobe/types';

import { supabase } from '../supabase';

/**
 * The account's settings row, which the phone syncs (src/sync/profile.ts): the newest updated_at wins
 * on every device, so a change here must be newer than the row.
 */
export type Lock = { id: string; slot: Slot };
export type Profile = { count: number; locks: Lock[]; occasionsOn: boolean };

type Row = { id: string; created_at: number; updated_at: number; outfit_count: unknown; locked: unknown; occasions_enabled: unknown };

const isLock = (value: unknown): value is Lock =>
  typeof (value as Lock | null)?.id === 'string' && typeof (value as Lock | null)?.slot === 'string';

async function readRow(): Promise<Row | null> {
  const { data, error } = await supabase.from('profiles')
    .select('id, created_at, updated_at, outfit_count, locked, occasions_enabled').is('deleted_at', null).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Row | null;
}

export async function loadProfile(): Promise<Profile> {
  const row = await readRow();
  const count = Number(row?.outfit_count);
  return {
    // 3, 4 or 5, and 4 by default, as in src/outfits/today/count.ts.
    count: [3, 4, 5].includes(count) ? count : 4,
    locks: Array.isArray(row?.locked) ? row.locked.filter(isLock).map(({ id, slot }) => ({ id, slot })) : [],
    occasionsOn: row?.occasions_enabled === true,
  };
}

/** Saves the locked clothes for every device of the account. */
export async function saveLocks(locks: Lock[]): Promise<void> {
  const now = Date.now();
  const row = await readRow();
  const locked = locks.map(({ id, slot }) => ({ id, slot }));
  if (row) {
    const { error } = await supabase.from('profiles')
      .update({ locked, updated_at: Math.max(now, Number(row.updated_at) + 1) }).eq('id', row.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('profiles').insert({ id: 'me', created_at: now, updated_at: now, deleted_at: null, locked });
    if (error) throw new Error(error.message);
  }
}

/** A dress takes the place of a base and a bottom, so it cannot be worn with either (src/outfits/lock/store.ts). */
const CLASHING: Partial<Record<Slot, readonly Slot[]>> = { dress: ['base', 'bottom'], base: ['dress'], bottom: ['dress'] };

/** Locks a garment in, in place of the lock in its slot and any it cannot be worn with. */
export function lockIn(locks: Lock[], garment: { id: string; category: Category }): Lock[] {
  const { slot } = CATEGORY_INFO[garment.category];
  const gone = new Set<Slot>([slot, ...(CLASHING[slot] ?? [])]);
  return [...locks.filter((lock) => !gone.has(lock.slot)), { id: garment.id, slot }];
}

/** Today's occasion, in this browser only and for today only, like on the phone. Null is All. */
const OCCASION_KEY = 'oevfits-web.occasion';

export function readOccasion(date: string): Occasion | null {
  try {
    const saved = JSON.parse(localStorage.getItem(OCCASION_KEY) ?? 'null') as { date?: string; occasion?: Occasion } | null;
    return saved?.date === date && OCCASIONS.includes(saved.occasion!) ? saved.occasion! : null;
  } catch {
    return null;
  }
}

export function writeOccasion(date: string, occasion: Occasion | null) {
  try {
    localStorage.setItem(OCCASION_KEY, JSON.stringify(occasion ? { date, occasion } : null));
  } catch {
    // Private mode: it lasts as long as the page.
  }
}
