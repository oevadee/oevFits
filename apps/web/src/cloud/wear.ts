import type { DayWeather } from '@oevfits/core/weather/types';

import { supabase } from '../supabase';

/**
 * "Wear this", "Not for me" and taking a choice back, written to the cloud as the phone writes them
 * on its own (src/outfits/storage/store.ts), so the phone pulls them like a change from another phone.
 * Every row keeps one version, the larger of its updated_at and deleted_at: a change must be newer than
 * the row, or the cloud keeps the old one.
 */
export type Versioned = { id: string; updated_at: number; deleted_at: number | null };

const versionOf = (row: Versioned) => Math.max(row.updated_at, row.deleted_at ?? 0);
/** The version of a change to this row. */
export const next = (row: Versioned, now: number) => Math.max(now, versionOf(row) + 1);

/** Same shape as the phone's ids: time plus randomness. */
export function createId(now: number): string {
  const random = Array.from({ length: 10 }, () => Math.floor(Math.random() * 36).toString(36));
  return `${now.toString(36)}-${random.join('')}`;
}

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

async function readOutfit(id: string): Promise<(Versioned & { date: string; outcome: string }) | null> {
  const { data, error } = await supabase.from('outfits').select('id, updated_at, deleted_at, date, outcome').eq('id', id).maybeSingle();
  check(error);
  return data as (Versioned & { date: string; outcome: string }) | null;
}

async function setOutcome(outfit: Versioned, outcome: 'shown' | 'chosen' | 'rejected', now: number) {
  const { error } = await supabase.from('outfits').update({ outcome, updated_at: next(outfit, now) }).eq('id', outfit.id);
  check(error);
}

/** Takes back what was worn on a date; that outfit counts as offered again. Resolves to whether there was one. */
async function clearWear(date: string, now: number): Promise<boolean> {
  const { data, error } = await supabase.from('wears').select('id, updated_at, deleted_at, outfit_id').eq('date', date).is('deleted_at', null);
  check(error);
  const wears = (data ?? []) as (Versioned & { outfit_id: string })[];
  for (const wear of wears) {
    const version = next(wear, now);
    const { error: failure } = await supabase.from('wears').update({ deleted_at: version, updated_at: version }).eq('id', wear.id);
    check(failure);
    const outfit = await readOutfit(wear.outfit_id);
    if (outfit && outfit.outcome === 'chosen') await setOutcome(outfit, 'shown', now);
  }
  return wears.length > 0;
}

/** Wears this outfit on its day, instead of any other. */
export async function chooseOutfit(id: string, weather: DayWeather | null = null): Promise<void> {
  const now = Date.now();
  const outfit = await readOutfit(id);
  if (!outfit || outfit.deleted_at !== null || outfit.outcome === 'rejected') throw new Error('gone');
  await clearWear(outfit.date, now);
  await setOutcome((await readOutfit(id)) ?? outfit, 'chosen', now);
  const { error } = await supabase.from('wears').insert({
    id: createId(now), created_at: now, updated_at: now, date: outfit.date, outfit_id: id,
    // What it was worn in, so ratings can learn how warm it felt. Only for the day's own weather.
    weather: weather?.date === outfit.date ? weather : null,
  });
  check(error);
}

export async function undoChoice(date: string): Promise<void> {
  await clearWear(date, Date.now());
}

/** "Not for me". Also takes back the choice. */
export async function rejectOutfit(id: string): Promise<void> {
  const now = Date.now();
  const outfit = await readOutfit(id);
  if (!outfit || outfit.deleted_at !== null) return;
  if (outfit.outcome === 'chosen') await clearWear(outfit.date, now);
  await setOutcome((await readOutfit(id)) ?? outfit, 'rejected', now);
}
