import { getDb } from '@/db/db';
import { subscribeOutfits } from '@/outfits/storage';
import { toBreakdown } from '@/outfits/storage/rows';
import { ratingValue } from '@/ratings/learn';
import { subscribeRatings } from '@/ratings/storage';
import type { Score } from '@/ratings/types';
import { listGarments, subscribe as subscribeWardrobe } from '@/wardrobe/storage';
import { STATUSES } from '@/wardrobe/types';

import { examplesOf, type History, type Offer } from './examples';
import { EMPTY_MODEL, train, type TasteModel } from './model';

type OfferRow = { id: string; date: string; outcome: Offer['outcome']; score: number; breakdown: string };

/**
 * Every outfit ever offered, also those replaced by "Show others" or new weather: they were seen.
 * Deleted chosen or rejected ones were taken back, so they say nothing.
 */
export async function loadHistory(): Promise<History> {
  const db = await getDb();
  const [rows, items, rated, garments] = await Promise.all([
    db.getAllAsync<OfferRow>(
      `SELECT id, date, outcome, score, breakdown FROM outfits
       WHERE deleted_at IS NULL OR outcome = 'shown' ORDER BY date, position`,
      [],
    ),
    db.getAllAsync<{ outfit_id: string; garment_id: string }>('SELECT outfit_id, garment_id FROM outfit_items', []),
    db.getAllAsync<{ outfit_id: string; look: Score; feel: Score; comfort: Score }>(
      `SELECT w.outfit_id, r.look, r.feel, r.comfort FROM ratings r JOIN wears w ON w.id = r.wear_id
       WHERE r.deleted_at IS NULL AND w.deleted_at IS NULL`,
      [],
    ),
    listGarments({ statuses: [...STATUSES] }),
  ]);
  const ids = new Map<string, string[]>();
  for (const { outfit_id, garment_id } of items) {
    const list = ids.get(outfit_id);
    if (list) list.push(garment_id);
    else ids.set(outfit_id, [garment_id]);
  }
  const offers = rows.map(({ id, date, outcome, score, breakdown }): Offer => {
    let taste = 0;
    try {
      taste = toBreakdown(JSON.parse(breakdown)).taste;
    } catch {
      // A damaged row still counts for what was worn.
    }
    return { id, date, outcome, score, taste, garmentIds: ids.get(id) ?? [] };
  });
  return {
    offers,
    ratings: new Map(rated.map(({ outfit_id, ...scores }) => [outfit_id, ratingValue(scores)])),
    garments: new Map(garments.map((garment) => [garment.id, garment])),
  };
}

let cached: Promise<TasteModel> | null = null;
let watching = false;

/**
 * The model, fitted again after every wear, "Not for me", rating or garment change. Never throws:
 * without it, outfits are still worth making.
 */
export function loadTasteModel(): Promise<TasteModel> {
  if (!watching) {
    watching = true;
    const forget = () => {
      cached = null;
    };
    subscribeOutfits(forget);
    subscribeRatings(forget);
    subscribeWardrobe(forget);
  }
  cached ??= loadHistory()
    .then((history) => train(examplesOf(history)))
    .catch((error: unknown) => {
      console.warn('Could not learn your taste', error);
      cached = null;
      return EMPTY_MODEL;
    });
  return cached;
}
