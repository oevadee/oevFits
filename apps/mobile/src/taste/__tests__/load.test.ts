import type { OutfitPlan } from '@oevfits/core/outfits/types';

import { getDb } from '@/db/db';
import * as outfits from '@/outfits/storage';
import * as ratings from '@/ratings/storage';

import { loadHistory, loadTasteModel } from '../load';

/** Stands in for the next reading of the wardrobe, once. */
let mockNextListing: Promise<never> | null = null;
jest.mock('@/wardrobe/storage', () => {
  const actual = jest.requireActual<typeof import('@/wardrobe/storage')>('@/wardrobe/storage');
  const listGarments: typeof actual.listGarments = (...args) => {
    const next = mockNextListing;
    mockNextListing = null;
    return next ?? actual.listGarments(...args);
  };
  return { ...actual, listGarments };
});
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () =>
    jest.requireActual<typeof import('@/db/testing')>('@/db/testing').createNodeDb(),
}));

const sql = async (query: string) => (await getDb()).getAllAsync<Record<string, unknown>>(query, []);
const plan = (base: string, bottom: string, taste = 0.6): OutfitPlan => ({
  items: [{ slot: 'base', garmentId: base }, { slot: 'bottom', garmentId: bottom }],
  score: 0.5, breakdown: { warmth: 1, taste, colour: 0.5, freshness: 1, pattern: 1 }, rare: false,
});

beforeEach(async () => {
  for (const table of ['ratings', 'wears', 'outfit_items', 'outfits', 'garment_photos', 'garments']) await sql(`DELETE FROM ${table}`);
  const garments = [['navy', 'tshirt', '#1b2a4a'], ['red', 'tshirt', '#c0262d'], ['beige', 'pants', '#d8c8a8'], ['green', 'pants', '#2e8b3a']];
  for (const [id, category, hex] of garments) {
    await sql(`INSERT INTO garments (id, created_at, updated_at, deleted_at, name, category, seasons, warmth, pattern, colors, rain_ok, status, note)
      VALUES ('${id}', 1, 1, NULL, '', '${category}', '[]', 1, 'solid', '[{"hex":"${hex}","share":1}]', 0, 'available', '')`);
    await sql(`INSERT INTO garment_photos (id, garment_id, created_at, updated_at, cutout_path, thumbnail_path, original_path, width, height)
      VALUES ('p-${id}', '${id}', 1, 1, 'c', 't', 'o', 10, 10)`);
  }
});

it('reads what was offered, worn, rejected, replaced and rated', async () => {
  const first = await outfits.saveDayOutfits('2026-12-01', [plan('navy', 'beige'), plan('red', 'green', 0.4)], 'append');
  // "Show others" replaces what was shown: it still counts as seen.
  await outfits.saveDayOutfits('2026-12-01', [plan('red', 'beige')], 'replace');
  const [, , third] = await outfits.saveDayOutfits('2026-12-01', [plan('navy', 'green'), plan('navy', 'beige')], 'append');
  await outfits.chooseOutfit(third!.id, null);
  const wearId = (await ratings.getWornDay('2026-12-01'))!.wearId;
  await ratings.saveRating(wearId, { look: 5, feel: 5, comfort: 5, warmth: 'right', note: '' });
  const day2 = await outfits.saveDayOutfits('2026-12-02', [plan('red', 'green')], 'append');
  await outfits.rejectOutfit(day2[0]!.id);

  const history = await loadHistory();
  expect(history.garments.size).toBe(4);
  const offers = history.offers.map(({ garmentIds, outcome, taste }) => [garmentIds.sort().join(' '), outcome, taste]);
  expect(offers).toHaveLength(6);
  expect(offers).toEqual(expect.arrayContaining([
    ['beige navy', 'shown', 0.6], ['green red', 'shown', 0.4], ['beige red', 'shown', 0.6], ['green navy', 'shown', 0.6],
    ['beige navy', 'chosen', 0.6], ['green red', 'rejected', 0.6],
  ]));
  expect(history.ratings.get(third!.id)).toBe(1);
  expect(first).toHaveLength(2);
});

it('learns again after a change, and not before', async () => {
  const empty = await loadTasteModel();
  expect(empty.answers).toBe(0);
  expect(await loadTasteModel()).toBe(empty);
  const [outfit] = await outfits.saveDayOutfits('2026-12-01', [plan('navy', 'beige')], 'append');
  await outfits.chooseOutfit(outfit!.id, null);
  const learned = await loadTasteModel();
  expect(learned).not.toBe(empty);
  expect(learned.answers).toBe(1);
  expect(learned.trust).toBeGreaterThan(0);
});

it('keeps a newer model when an older load fails', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  let fail!: (error: Error) => void;
  mockNextListing = new Promise((_, reject) => (fail = reject));
  const [outfit] = await outfits.saveDayOutfits('2026-12-01', [plan('navy', 'beige')], 'append');
  const old = loadTasteModel();
  await outfits.chooseOutfit(outfit!.id, null);
  const fresh = loadTasteModel();
  expect(fresh).not.toBe(old);
  fail(new Error('disk'));
  await old;
  expect(warn).toHaveBeenCalledTimes(1);
  expect(loadTasteModel()).toBe(fresh);
  expect((await fresh).answers).toBe(1);
  warn.mockRestore();
});

it('fits a model that a change made old only once, for everyone who asked', async () => {
  const [outfit] = await outfits.saveDayOutfits('2026-12-01', [plan('navy', 'beige')], 'append');
  const old = loadTasteModel();
  await outfits.chooseOutfit(outfit!.id, null);
  // Asked before the wear was saved, and still given what knows about it.
  expect((await old).answers).toBe(1);
  expect(await loadTasteModel()).toBe(await old);
});
