import type { OutfitPlan } from '@oevfits/core/outfits/types';
import type { RatingInput } from '@oevfits/core/ratings/types';
import type { DayWeather } from '@oevfits/core/weather/types';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { getDb } from '@/db/db';
import * as outfits from '@/outfits/storage';
import * as wardrobe from '@/wardrobe/storage/store';

import * as backup from './backup';
import * as ratings from './index';

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () =>
    jest.requireActual<typeof import('@/db/testing')>('@/db/testing').createNodeDb(),
}));

const TODAY = '2026-12-17';
const YESTERDAY = '2026-12-16';
const good: RatingInput = { look: 5, feel: 4, comfort: 3, warmth: 'right', note: 'miło' };
const weather: DayWeather = {
  date: TODAY, feelsDay: 1, feelsHigh: 3, feelsLow: -2, rainChance: 80, rainMm: 2, wet: true,
  code: 71, source: 'forecast', fetchedAt: 5,
};
const plan = (...ids: string[]): OutfitPlan => ({
  items: [{ slot: 'base', garmentId: ids[0] ?? 'a' }, { slot: 'bottom', garmentId: ids[1] ?? 'pants' }],
  score: 0.5, breakdown: { warmth: 1, taste: 0.5, colour: 0.25, freshness: 0.1, pattern: 0 }, rare: true,
});
const sql = async (query: string) => (await getDb()).getAllAsync<Record<string, unknown>>(query, []);

/** Wears an outfit and returns the id of that wear. */
async function wear(date: string, ...ids: string[]): Promise<string> {
  const day = await outfits.saveDayOutfits(date, [plan(...ids)], 'append');
  await outfits.chooseOutfit(day.at(-1)?.id ?? '', { ...weather, date });
  return (await ratings.getWornDay(date))?.wearId ?? '';
}
const day = (n: number) => new Date(Date.UTC(2026, 0, n)).toISOString().slice(0, 10);

beforeEach(async () => {
  for (const table of ['ratings', 'wears', 'outfit_items', 'outfits', 'garments']) await sql(`DELETE FROM ${table}`);
  for (const id of ['a', 'b', 'pants']) {
    await sql(`INSERT INTO garments (id, created_at, updated_at, deleted_at, name, category, seasons, warmth, pattern, colors, rain_ok, status, note) VALUES ('${id}', 1, 1, NULL, '', 'tshirt', '[]', 1, 'solid', '[]', 0, 'available', '')`);
  }
});

it('saves, changes and deletes the rating of a worn day', async () => {
  expect(await ratings.getWornDay(TODAY)).toBeNull();
  const wearId = await wear(TODAY);
  expect(await ratings.getWornDay(TODAY)).toEqual({
    wearId, date: TODAY, weather, rating: null,
    outfit: { ...plan(), id: expect.any(String), date: TODAY, outcome: 'chosen' },
  });
  const heard = jest.fn();
  ratings.subscribeRatings(heard);

  expect(await ratings.saveRating(wearId, good)).toBe(true);
  const first = (await ratings.getWornDay(TODAY))?.rating;
  expect(first).toEqual({ ...good, id: expect.any(String), createdAt: expect.any(Number), updatedAt: expect.any(Number) });
  await ratings.saveRating(wearId, { ...good, look: 1, warmth: 'hot', note: '' });
  expect((await ratings.getWornDay(TODAY))?.rating).toMatchObject({ id: first?.id, look: 1, warmth: 'hot', note: '' });
  expect(heard).toHaveBeenCalledTimes(2);

  await ratings.deleteRating(wearId);
  await ratings.deleteRating(wearId);
  expect(heard).toHaveBeenCalledTimes(3);
  expect((await ratings.getWornDay(TODAY))?.rating).toBeNull();
  await ratings.saveRating(wearId, good);
  expect((await ratings.getWornDay(TODAY))?.rating?.id).not.toBe(first?.id);
});

it('leaves a rating with the outfit it was about', async () => {
  const old = await wear(TODAY, 'a');
  await ratings.saveRating(old, good);
  const next = await wear(TODAY, 'b');
  expect(await ratings.getWornDay(TODAY)).toMatchObject({ wearId: next, rating: null });
  expect(await ratings.listRatedDays()).toEqual([]);
  expect(await ratings.saveRating(old, good)).toBe(false);
  expect(await ratings.saveRating('unknown', good)).toBe(false);
  await outfits.undoChoice(TODAY);
  expect(await ratings.getWornDay(TODAY)).toBeNull();
});

it('refuses a rating that is out of range, and skips damaged rows', async () => {
  const wearId = await wear(TODAY);
  await expect(ratings.saveRating(wearId, { ...good, look: 6 as 5 })).rejects.toThrow(RangeError);
  await expect(ratings.saveRating(wearId, { ...good, feel: 2.5 as 5 })).rejects.toThrow(RangeError);
  await ratings.saveRating(wearId, good);
  await sql('UPDATE ratings SET look = 2.5');
  expect((await ratings.getWornDay(TODAY))?.rating).toBeNull();
  expect(await ratings.listRatedDays()).toEqual([]);
  // Rating it again repairs the row.
  expect(await ratings.saveRating(wearId, good)).toBe(true);
  expect((await ratings.getWornDay(TODAY))?.rating).toMatchObject(good);
});

it('keeps days in the history when their clothes are deleted', async () => {
  await ratings.saveRating(await wear(YESTERDAY, 'a', 'pants'), good);
  await ratings.saveRating(await wear(TODAY, 'b', 'pants'), good);
  await wardrobe.deleteGarment('a');
  expect((await ratings.listWornDays()).map(({ outfit }) => outfit.items.length)).toEqual([2, 1]);
  expect((await ratings.listRatedDays()).map(({ complete }) => complete)).toEqual([true, false]);
  await wardrobe.deleteGarment('pants');
  expect(await ratings.listWornDays()).toMatchObject([
    { date: TODAY, outfit: { items: [{ slot: 'base', garmentId: 'b' }] } },
    { date: YESTERDAY, outfit: { items: [] }, rating: good },
  ]);
});

it('lists worn days newest first, in pages', async () => {
  for (const n of [3, 1, 5, 2, 4]) await wear(day(n));
  await outfits.saveDayOutfits(day(9), [plan()], 'append');
  const dates = async (options?: object) => (await ratings.listWornDays(options)).map(({ date }) => date);
  expect(await dates()).toEqual([5, 4, 3, 2, 1].map(day));
  expect(await dates({ limit: 2 })).toEqual([5, 4].map(day));
  expect(await dates({ limit: 2, before: day(4) })).toEqual([3, 2].map(day));
  expect(await dates({ before: day(1) })).toEqual([]);
});

it('asks about yesterday first, then today, and never about older days', async () => {
  await wear('2026-12-15');
  expect(await ratings.getUnrated(TODAY)).toBeNull();
  const today = await wear(TODAY, 'a');
  expect((await ratings.getUnrated(TODAY))?.date).toBe(TODAY);
  const yesterday = await wear(YESTERDAY, 'b', 'b');
  expect((await ratings.getUnrated(TODAY))?.date).toBe(YESTERDAY);
  await ratings.saveRating(yesterday, good);
  expect((await ratings.getUnrated(TODAY))?.date).toBe(TODAY);
  await ratings.saveRating(today, good);
  expect(await ratings.getUnrated(TODAY)).toBeNull();
  await ratings.deleteRating(yesterday);
  await wardrobe.deleteGarment('b');
  expect(await ratings.getUnrated(TODAY)).toBeNull();
  expect((await ratings.getUnrated('2027-01-01'))).toBeNull();
});

describe('restoring', () => {
  const clone = async () => (await backup.listStoredRatings([{ id: (await ratings.getWornDay(TODAY))?.wearId ?? '' }]))[0]!;
  const none = new Set<string>();

  it('never replaces what is newer on the phone', async () => {
    const wearId = await wear(TODAY);
    await ratings.saveRating(wearId, good);
    const saved = await clone();
    expect(await backup.listStoredRatings([])).toEqual([]);
    expect(await backup.restoreRating(saved)).toBe(false);
    const later = { ...saved, updatedAt: saved.updatedAt + 1e6, look: 1 as const };
    expect(await backup.ratingNeedsRestore(later, none)).toBe(true);
    expect(await backup.restoreRating(later)).toBe(true);
    expect((await ratings.getWornDay(TODAY))?.rating?.look).toBe(1);
    expect(await backup.restoreRating(saved)).toBe(false);

    // Another rating of the same day stays, even when the one in the backup is later.
    const other = { ...later, id: 'other', updatedAt: later.updatedAt + 1e6 };
    expect(await backup.ratingNeedsRestore(other, none)).toBe(false);
    expect(await backup.restoreRating(other)).toBe(false);
  });

  it('respects a later deletion, and needs the wear', async () => {
    const wearId = await wear(TODAY);
    await ratings.saveRating(wearId, good);
    const saved = await clone();
    jest.spyOn(Date, 'now').mockReturnValueOnce(saved.updatedAt + 5);
    await ratings.deleteRating(wearId);
    expect(await backup.restoreRating(saved)).toBe(false);
    const orphan = { ...saved, id: 'x', wearId: 'gone' };
    expect(await backup.ratingNeedsRestore(orphan, none)).toBe(false);
    expect(await backup.ratingNeedsRestore(orphan, new Set(['gone']))).toBe(true);
    expect(await backup.restoreRating(orphan)).toBe(false);
  });

  it('refuses damaged entries', () => {
    const entry = { ...good, id: 'r', wearId: 'w', createdAt: 1, updatedAt: 2 };
    expect(backup.parseRating({ ...entry, extra: 1 })).toEqual(entry);
    expect(backup.parseRating({ ...entry, note: 7 })).toEqual({ ...entry, note: '' });
    for (const bad of [{ look: 0 }, { feel: '5' }, { comfort: 4.5 }, { warmth: 'icy' }, { id: '../x' }, { wearId: null }, { updatedAt: -1 }]) {
      expect(backup.parseRating({ ...entry, ...bad })).toBeNull();
    }
  });
});

describe('hooks', () => {
  it('follow ratings, choices and deleted garments', async () => {
    const { result } = await renderHook(() => ({ day: ratings.useWornDay(TODAY), open: ratings.useUnrated(TODAY) }));
    await waitFor(() => expect(result.current.day.loading).toBe(false));
    expect(result.current.day.day).toBeNull();
    let wearId = '';
    await act(async () => void (wearId = await wear(TODAY, 'a')));
    await waitFor(() => expect(result.current.open.day?.wearId).toBe(wearId));
    await act(async () => void (await ratings.saveRating(wearId, good)));
    await waitFor(() => expect(result.current.day.day?.rating?.look).toBe(5));
    await waitFor(() => expect(result.current.open.day).toBeNull());
    await act(async () => wardrobe.deleteGarment('a'));
    await waitFor(() => expect(result.current.day.day?.outfit.items).toHaveLength(1));
  });

  it('load more pages, also when asked too often', async () => {
    for (let n = 1; n <= 70; n++) await wear(day(n));
    const { result } = await renderHook(() => ratings.useWornDays());
    await waitFor(() => expect(result.current.days).toHaveLength(30));
    for (const [length, hasMore] of [[60, true], [70, false], [70, false]] as const) {
      await act(async () => {
        result.current.loadMore();
        result.current.loadMore();
      });
      await waitFor(() => expect(result.current.days).toHaveLength(length));
      expect(result.current.hasMore).toBe(hasMore);
    }
    await act(async () => void (await ratings.saveRating(result.current.days[69]?.wearId ?? '', good)));
    await waitFor(() => expect(result.current.days[69]?.rating).toMatchObject(good));
    expect(new Set(result.current.days.map(({ date }) => date)).size).toBe(70);
  });
});
