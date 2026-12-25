import { toBreakdown } from '@oevfits/core/outfits/storage/rows';
import type { Basis, PlanStore } from '@oevfits/core/outfits/today/plan';
import { OUTFIT_SLOTS, type DayOutfit, type OutfitHistory, type OutfitItem, type OutfitPlan } from '@oevfits/core/outfits/types';
import { learn, ratingValue } from '@oevfits/core/ratings/learn/learn';
import type { RatedDay, Score, WarmthFelt } from '@oevfits/core/ratings/types';
import { examplesOf, type History } from '@oevfits/core/taste/examples';
import { train } from '@oevfits/core/taste/model';
import { toDetails } from '@oevfits/core/wardrobe/storage/rows';
import type { Garment } from '@oevfits/core/wardrobe/types';
import type { DayWeather } from '@oevfits/core/weather/types';

import { createId } from '../cloud/wear';
import { supabase } from '../supabase';

/**
 * The phone's planning store (src/outfits/storage), on the cloud rows instead of the phone's
 * database. Everything is read once per plan; what is written goes to the cloud as the phone pushes
 * it, so the phone pulls new outfits like ones from another phone.
 */
type Row = Record<string, unknown>;
type OutfitRow = {
  id: string; createdAt: number; updatedAt: number; deletedAt: number | null; date: string; position: number;
  outcome: DayOutfit['outcome']; score: number; breakdown: unknown; rare: boolean; items: OutfitItem[];
};
type WearRow = { id: string; date: string; outfitId: string; weather: unknown };
type RatingRow = { id: string; createdAt: number; updatedAt: number; wearId: string; look: Score; feel: Score; comfort: Score; warmth: WarmthFelt; note: string };

export type Snapshot = {
  /** Every garment that is not deleted, whatever its status. */
  garments: Garment[];
  deleted: Set<string>;
  outfits: OutfitRow[];
  wears: WearRow[];
  ratings: RatingRow[];
};

const PAGE = 1000;
async function all(table: string, columns: string, liveOnly: boolean): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase.from(table).select(columns);
    if (liveOnly) query = query.is('deleted_at', null);
    const { data, error } = await query.order('id').range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as unknown as Row[]));
    if (!data || data.length < PAGE) return rows;
  }
}

const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const RANK = new Map<string, number>(OUTFIT_SLOTS.map((slot, index) => [slot, index]));

function itemsOf(value: unknown): OutfitItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is OutfitItem => typeof item?.garmentId === 'string' && RANK.has(item?.slot))
    .map(({ slot, garmentId }) => ({ slot, garmentId }))
    .sort((a, b) => RANK.get(a.slot)! - RANK.get(b.slot)!);
}

export async function loadSnapshot(): Promise<Snapshot> {
  const [garmentRows, photoRows, outfitRows, wearRows, ratingRows] = await Promise.all([
    all('garments', 'id, created_at, updated_at, deleted_at, name, category, seasons, warmth, pattern, colors, rain_ok, occasions, status, note', false),
    all('garment_photos', 'garment_id, cutout_path, thumbnail_path, original_path, width, height, created_at', true),
    // Deleted outfits too: they were offered, which "Show others" and the taste model need.
    all('outfits', 'id, created_at, updated_at, deleted_at, date, position, outcome, score, breakdown, rare, items', false),
    all('wears', 'id, date, outfit_id, weather', true),
    all('ratings', 'id, created_at, updated_at, wear_id, look, feel, comfort, warmth, note', true),
  ]);
  const photos = new Map<string, Row>();
  for (const row of photoRows) {
    const current = photos.get(String(row.garment_id));
    if (!current || num(row.created_at) > num(current.created_at)) photos.set(String(row.garment_id), row);
  }
  const deleted = new Set<string>();
  const garments: Garment[] = [];
  for (const row of garmentRows) {
    const id = String(row.id);
    if (row.deleted_at != null) {
      deleted.add(id);
      continue;
    }
    const photo = photos.get(id);
    garments.push({
      ...toDetails({ ...row, rainOk: row.rain_ok }),
      id, createdAt: num(row.created_at), updatedAt: num(row.updated_at),
      photo: {
        cutoutPath: String(photo?.cutout_path ?? ''), thumbnailPath: String(photo?.thumbnail_path ?? ''),
        originalPath: String(photo?.original_path ?? ''), width: num(photo?.width) || 1, height: num(photo?.height) || 1,
      },
    });
  }
  return {
    garments,
    deleted,
    outfits: outfitRows.map((row) => ({
      id: String(row.id), createdAt: num(row.created_at), updatedAt: num(row.updated_at),
      deletedAt: typeof row.deleted_at === 'number' ? row.deleted_at : null, date: String(row.date), position: num(row.position),
      outcome: row.outcome as DayOutfit['outcome'], score: num(row.score), breakdown: row.breakdown, rare: row.rare === true,
      items: itemsOf(row.items),
    })).filter(({ outcome, items }) => ['shown', 'chosen', 'rejected'].includes(outcome) && items.length > 0),
    wears: wearRows.map((row) => ({ id: String(row.id), date: String(row.date), outfitId: String(row.outfit_id), weather: row.weather })),
    ratings: ratingRows.map((row) => ({
      id: String(row.id), createdAt: num(row.created_at), updatedAt: num(row.updated_at), wearId: String(row.wear_id),
      look: num(row.look) as Score, feel: num(row.feel) as Score, comfort: num(row.comfort) as Score,
      warmth: row.warmth as WarmthFelt, note: typeof row.note === 'string' ? row.note : '',
    })),
  };
}

function daysBefore(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
}

const toDay = (row: OutfitRow): DayOutfit => ({
  id: row.id, date: row.date, outcome: row.outcome, score: row.score, breakdown: toBreakdown(row.breakdown), rare: row.rare, items: row.items,
});

function toWeather(value: unknown): DayWeather | null {
  const day = value as Partial<DayWeather> | null;
  return day && typeof day.feelsDay === 'number' && typeof day.date === 'string' ? (day as DayWeather) : null;
}

/** Everything ever offered, for the taste model: the phone's loadHistory (src/taste/load.ts). */
export function historyOf(snapshot: Snapshot): History {
  const wears = new Map(snapshot.wears.map((wear) => [wear.id, wear]));
  const ratings = new Map<string, number>();
  for (const rating of snapshot.ratings) {
    const wear = wears.get(rating.wearId);
    if (wear) ratings.set(wear.outfitId, ratingValue(rating));
  }
  const offers = snapshot.outfits
    .filter((row) => row.deletedAt === null || row.outcome === 'shown')
    .sort((a, b) => (a.date === b.date ? a.position - b.position : a.date < b.date ? -1 : 1))
    .map((row) => ({
      id: row.id, date: row.date, outcome: row.outcome, score: row.score, taste: toBreakdown(row.breakdown).taste,
      garmentIds: row.items.map(({ garmentId }) => garmentId),
    }));
  return { offers, ratings, garments: new Map(snapshot.garments.map((garment) => [garment.id, garment])) };
}

const BASIS_KEY = 'oevfits-web.basis';

export function cloudStore(snapshot: Snapshot): PlanStore {
  const { deleted } = snapshot;
  const live = new Set(snapshot.garments.map(({ id }) => id));
  const complete = (row: OutfitRow) => row.items.every(({ garmentId }) => !deleted.has(garmentId));
  const ids = (row: OutfitRow) => row.items.map(({ garmentId }) => garmentId);
  const byPosition = (a: OutfitRow, b: OutfitRow) => a.position - b.position || a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1);

  const getDayOutfits = async (date: string) => snapshot.outfits
    .filter((row) => row.date === date && row.deletedAt === null && row.outcome !== 'rejected' && complete(row))
    .sort(byPosition).map(toDay);

  const getOffered = async (date: string) => snapshot.outfits
    .filter((row) => row.date === date && row.outcome !== 'rejected' && complete(row))
    .sort((a, b) => a.createdAt - b.createdAt).map(ids);

  const getHistory = async (beforeDate: string): Promise<OutfitHistory> => {
    const from = daysBefore(beforeDate, 60);
    const outfits = new Map(snapshot.outfits.map((row) => [row.id, row]));
    const kept = (row: OutfitRow) => ids(row).filter((id) => live.has(id));
    const entry = (date: string, row: OutfitRow | undefined) => {
      const garmentIds = row ? kept(row) : [];
      return garmentIds.length > 0 ? [{ date, garmentIds }] : [];
    };
    const worn = snapshot.wears.filter(({ date }) => date >= from && date < beforeDate)
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .flatMap(({ date, outfitId }) => entry(date, outfits.get(outfitId)));
    const others = snapshot.outfits
      .filter((row) => row.deletedAt === null && complete(row) &&
        (row.outcome === 'rejected' || (row.outcome === 'shown' && row.date >= from && row.date < beforeDate)))
      .sort((a, b) => (a.date === b.date ? a.position - b.position : a.date < b.date ? 1 : -1));
    return {
      worn,
      passed: others.filter((row) => row.outcome === 'shown').flatMap((row) => entry(row.date, row)),
      rejected: others.filter((row) => row.outcome === 'rejected').flatMap((row) => entry(row.date, row)),
    };
  };

  const saveDayOutfits = async (date: string, plans: OutfitPlan[], mode: 'replace' | 'append') => {
    const now = Date.now();
    if (mode === 'replace') {
      for (const row of snapshot.outfits) {
        if (row.date !== date || row.outcome !== 'shown' || row.deletedAt !== null) continue;
        const version = Math.max(now, Math.max(row.updatedAt, row.deletedAt ?? 0) + 1);
        const { error } = await supabase.from('outfits').update({ deleted_at: version, updated_at: version }).eq('id', row.id);
        if (error) throw new Error(error.message);
        row.deletedAt = version;
        row.updatedAt = version;
      }
    }
    const first = Math.max(-1, ...snapshot.outfits.filter((row) => row.date === date && row.deletedAt === null).map((row) => row.position)) + 1;
    const rows: OutfitRow[] = plans.map((plan, index) => ({
      id: createId(now), createdAt: now, updatedAt: now, deletedAt: null, date, position: first + index, outcome: 'shown',
      score: plan.score, breakdown: plan.breakdown, rare: plan.rare, items: plan.items,
    }));
    if (rows.length > 0) {
      const { error } = await supabase.from('outfits').insert(rows.map((row) => ({
        id: row.id, created_at: row.createdAt, updated_at: row.updatedAt, deleted_at: null, date: row.date, position: row.position,
        outcome: row.outcome, score: row.score, breakdown: row.breakdown, rare: row.rare,
        items: row.items.map(({ slot, garmentId }) => ({ slot, garmentId })),
      })));
      if (error) throw new Error(error.message);
      snapshot.outfits.push(...rows);
    }
    return getDayOutfits(date);
  };

  const ratedDays = (): RatedDay[] => {
    const outfits = new Map(snapshot.outfits.filter((row) => row.deletedAt === null).map((row) => [row.id, row]));
    const wears = new Map(snapshot.wears.map((wear) => [wear.id, wear]));
    return snapshot.ratings.flatMap(({ wearId, ...rating }) => {
      const wear = wears.get(wearId);
      const outfit = wear && outfits.get(wear.outfitId);
      if (!wear || !outfit) return [];
      const shown = { ...toDay(outfit), items: outfit.items.filter(({ garmentId }) => !deleted.has(garmentId)) };
      return [{ wearId, date: wear.date, outfit: shown, weather: toWeather(wear.weather), rating, complete: complete(outfit) }];
    });
  };

  return {
    getDayOutfits,
    getOffered,
    getHistory,
    saveDayOutfits,
    readBasis: (date) => {
      try {
        const basis = JSON.parse(localStorage.getItem(BASIS_KEY) ?? 'null') as Basis | null;
        return basis?.date === date ? basis : null;
      } catch {
        return null;
      }
    },
    writeBasis: (basis) => {
      try {
        localStorage.setItem(BASIS_KEY, JSON.stringify(basis));
      } catch {
        // Only how today's outfits were made: the next plan writes it again.
      }
      return basis;
    },
    loadLearned: async () => learn(ratedDays(), snapshot.garments),
    loadTasteModel: async () => train(examplesOf(historyOf(snapshot))),
  };
}
