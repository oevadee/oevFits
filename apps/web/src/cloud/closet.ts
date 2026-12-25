import {
  CATEGORIES, PATTERNS,
  type Category, type GarmentColor, type Level, type Occasion, type Pattern, type Season, type Slot, type Status,
} from '@oevfits/core/wardrobe/types';

import { supabase } from '../supabase';

/** The owner's own rows, as the phone pushed them. Row level security returns nobody else's. */
export type Garment = {
  id: string;
  name: string;
  category: Category;
  seasons: Season[];
  warmth: Level;
  pattern: Pattern;
  colors: GarmentColor[];
  rainOk: boolean;
  occasions: Occasion[];
  status: Status;
  note: string;
  createdAt: number;
  /** Paths in the garments bucket, without the owner's id. Null when it has no photo yet. */
  thumbnail: string | null;
  cutout: string | null;
  original: string | null;
};

export type OutfitItem = { slot: Slot; garmentId: string };
export type Outfit = { id: string; date: string; position: number; outcome: 'shown' | 'chosen' | 'rejected'; items: OutfitItem[] };
export type Weather = { feelsDay: number; rainChance: number; code: number | null };
export type Wear = { id: string; date: string; outfitId: string; weather: Weather | null };
export type Rating = { wearId: string; look: number; feel: number; comfort: number; warmth: 'cold' | 'right' | 'hot'; note: string };

export type Closet = {
  garments: Map<string, Garment>;
  outfits: Map<string, Outfit>;
  /** By date, the latest wear of each day. */
  wears: Map<string, Wear>;
  /** By wear id. */
  ratings: Map<string, Rating>;
};

type Row = Record<string, unknown>;
const PAGE = 1000;

/** Every live row of a table, page by page. */
async function all(table: string, columns: string, filter?: (query: any) => any): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase.from(table).select(columns).is('deleted_at', null);
    if (filter) query = filter(query);
    const { data, error } = await query.order('id').range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as unknown as Row[]));
    if (!data || data.length < PAGE) return rows;
  }
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const list = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

/** YYYY-MM-DD of the local calendar. */
export function dayOf(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export async function fetchCloset(): Promise<Closet> {
  const yesterday = dayOf(new Date(Date.now() - 86_400_000));
  const [garmentRows, photoRows, outfitRows, wearRows, ratingRows] = await Promise.all([
    all('garments', 'id, name, category, seasons, warmth, pattern, colors, rain_ok, occasions, status, note, created_at'),
    all('garment_photos', 'id, garment_id, cutout_path, thumbnail_path, original_path, created_at'),
    // Chosen outfits for History, and the suggestions of the last two days for Today.
    all('outfits', 'id, date, position, outcome, items', (query) => query.or(`outcome.eq.chosen,date.gte.${yesterday}`)),
    all('wears', 'id, date, outfit_id, weather, updated_at'),
    all('ratings', 'id, wear_id, look, feel, comfort, warmth, note'),
  ]);

  // The newest photo of each garment.
  const photos = new Map<string, Row>();
  for (const row of photoRows) {
    const current = photos.get(text(row.garment_id));
    if (!current || Number(row.created_at) > Number(current.created_at)) photos.set(text(row.garment_id), row);
  }

  const garments = new Map<string, Garment>();
  for (const row of garmentRows) {
    const category = text(row.category) as Category;
    if (!CATEGORIES.includes(category)) continue;
    const photo = photos.get(text(row.id));
    garments.set(text(row.id), {
      id: text(row.id),
      name: text(row.name),
      category,
      seasons: list<Season>(row.seasons),
      warmth: (Number(row.warmth) || 3) as Level,
      pattern: PATTERNS.find((pattern) => pattern === row.pattern) ?? 'solid',
      colors: list<GarmentColor>(row.colors),
      rainOk: row.rain_ok === true,
      occasions: list<Occasion>(row.occasions),
      status: text(row.status) as Status,
      note: text(row.note),
      createdAt: Number(row.created_at) || 0,
      thumbnail: photo ? text(photo.thumbnail_path) || null : null,
      cutout: photo ? text(photo.cutout_path) || null : null,
      original: photo ? text(photo.original_path) || null : null,
    });
  }

  const outfits = new Map<string, Outfit>(outfitRows.map((row) => [text(row.id), {
    id: text(row.id),
    date: text(row.date),
    position: Number(row.position) || 0,
    outcome: text(row.outcome) as Outfit['outcome'],
    items: list<OutfitItem>(row.items),
  }]));

  const wears = new Map<string, Wear & { at: number }>();
  for (const row of wearRows) {
    const date = text(row.date);
    const at = Number(row.updated_at) || 0;
    const current = wears.get(date);
    if (current && current.at >= at) continue;
    const weather = row.weather as Row | null;
    wears.set(date, {
      id: text(row.id), date, outfitId: text(row.outfit_id), at,
      weather: weather && typeof weather.feelsDay === 'number'
        ? { feelsDay: weather.feelsDay, rainChance: Number(weather.rainChance) || 0, code: typeof weather.code === 'number' ? weather.code : null }
        : null,
    });
  }

  const ratings = new Map<string, Rating>(ratingRows.map((row) => [text(row.wear_id), {
    wearId: text(row.wear_id),
    look: Number(row.look), feel: Number(row.feel), comfort: Number(row.comfort),
    warmth: text(row.warmth) as Rating['warmth'],
    note: text(row.note),
  }]));

  return { garments, outfits, wears, ratings };
}

/** Out of 5: the mean of look, feel and comfort. */
export const scoreOf = (rating: Rating) => (rating.look + rating.feel + rating.comfort) / 3;
