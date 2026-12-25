import type { OutfitPlan } from '@oevfits/core/outfits/types';
import type { DayWeather } from '@oevfits/core/weather/types';


jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () =>
    jest.requireActual<typeof import('@/db/testing')>('@/db/testing').createNodeDb(),
}));

let storage: typeof import('./index');
let getDb: typeof import('@/db/db').getDb;

const DAY = '2026-12-17';
const weather: DayWeather = {
  date: DAY, feelsDay: 1, feelsHigh: 3, feelsLow: -2, rainChance: 80, rainMm: 2, wet: true,
  code: 71, source: 'forecast', fetchedAt: 5,
};
const plan = (top: string, score = 0.5): OutfitPlan => ({
  items: [
    { slot: 'base', garmentId: top }, { slot: 'bottom', garmentId: 'pants' }, { slot: 'shoes', garmentId: 'shoes' },
  ],
  score,
  breakdown: { warmth: 1, taste: 0.5, colour: 0.25, freshness: 0.1, pattern: 0 },
  rare: score > 0.8,
});
const tops = async (date = DAY) =>
  (await storage.getDayOutfits(date)).map(({ items, outcome }) => `${items[0]?.garmentId} ${outcome}`);
const sql = async (query: string) => (await getDb()).getAllAsync<Record<string, unknown>>(query, []);
const deleteGarment = (id: string) => sql(`UPDATE garments SET deleted_at = 9 WHERE id = '${id}'`);

async function save(date: string, ...names: string[]): Promise<string[]> {
  const day = await storage.saveDayOutfits(date, names.map((name) => plan(name)), 'append');
  return day.slice(-names.length).map((outfit) => outfit.id);
}

beforeEach(async () => {
  jest.resetModules();
  storage = require('./index');
  ({ getDb } = require('@/db/db') as typeof import('@/db/db'));
  for (const id of ['a', 'b', 'c', 'd', 'pants', 'shoes']) {
    await sql(`INSERT INTO garments (id, created_at, updated_at, deleted_at, name, category, seasons, warmth, pattern, colors, rain_ok, status, note) VALUES
      ('${id}', 1, 1, NULL, '', 'tshirt', '[]', 1, 'solid', '[]', 0, 'available', '')`);
  }
});

it('reads a day back as it was saved, in order', async () => {
  const shuffled = { ...plan('a', 0.9), items: [...plan('a').items].reverse() };
  const saved = await storage.saveDayOutfits(DAY, [shuffled, plan('b')], 'replace');
  expect(saved).toEqual([
    { ...plan('a', 0.9), id: expect.any(String), date: DAY, outcome: 'shown' },
    { ...plan('b'), id: expect.any(String), date: DAY, outcome: 'shown' },
  ]);
  expect(await storage.getDayOutfits(DAY)).toEqual(saved);
  expect(await storage.getDayOutfits('2026-12-18')).toEqual([]);
});

it('replaces only what nobody picked or rejected, and appends at the end', async () => {
  const [a = '', b = ''] = await save(DAY, 'a', 'b', 'c');
  await storage.chooseOutfit(b, null);
  await storage.rejectOutfit(a);
  await storage.saveDayOutfits(DAY, [plan('d')], 'replace');
  expect(await tops()).toEqual(['b chosen', 'd shown']);
  await save(DAY, 'a');
  expect(await tops()).toEqual(['b chosen', 'd shown', 'a shown']);
  expect(await sql("SELECT id FROM outfits WHERE outcome = 'rejected' AND deleted_at IS NULL")).toHaveLength(1);
});

it('saves nothing when one outfit cannot be saved', async () => {
  await save(DAY, 'a');
  await expect(storage.saveDayOutfits(DAY, [plan('b'), plan('unknown')], 'replace')).rejects.toThrow('FOREIGN KEY');
  await expect(storage.saveDayOutfits('17.12.2026', [plan('b')], 'append')).rejects.toThrow('CHECK');
  expect(await tops()).toEqual(['a shown']);
});

it('keeps one wear per date', async () => {
  const [a = '', b = ''] = await save(DAY, 'a', 'b');
  expect(await storage.chooseOutfit(a, weather)).toBe(true);
  expect(await storage.chooseOutfit(b, null)).toBe(true);
  expect(await storage.chooseOutfit(b, weather)).toBe(true);
  expect(await tops()).toEqual(['a shown', 'b chosen']);
  const wears = await sql('SELECT outfit_id, date, weather FROM wears WHERE deleted_at IS NULL');
  expect(wears).toEqual([{ outfit_id: b, date: DAY, weather: JSON.stringify(weather) }]);

  await storage.undoChoice(DAY);
  expect(await tops()).toEqual(['a shown', 'b shown']);
  expect(await sql('SELECT id FROM wears WHERE deleted_at IS NULL')).toEqual([]);
});

it('rejecting hides the outfit and takes back the choice', async () => {
  const [a = ''] = await save(DAY, 'a');
  await storage.chooseOutfit(a, null);
  expect(await storage.rejectOutfit(a)).toBe(true);
  expect(await tops()).toEqual([]);
  expect(await sql('SELECT id FROM wears WHERE deleted_at IS NULL')).toEqual([]);
  expect(await storage.chooseOutfit(a, null)).toBe(false);
  expect(await storage.rejectOutfit('unknown')).toBe(false);
  expect(await storage.chooseOutfit('unknown', null)).toBe(false);
});

it('skips outfits with a deleted garment', async () => {
  const [a = ''] = await save(DAY, 'a', 'b');
  await deleteGarment('a');
  expect(await tops()).toEqual(['b shown']);
  expect(await storage.chooseOutfit(a, null)).toBe(false);
});

it('collects the history before a date, and every rejection', async () => {
  const [old = ''] = await save('2025-01-01', 'a');
  await storage.rejectOutfit(old);
  await storage.chooseOutfit((await save('2026-10-17', 'a'))[0] ?? '', null); // 61 days ago
  await storage.chooseOutfit((await save('2026-10-18', 'b'))[0] ?? '', null); // 60 days ago
  const [c = ''] = await save('2026-12-16', 'c', 'd');
  await storage.chooseOutfit(c, null);
  const [today = '', rejected = ''] = await save(DAY, 'a', 'b', 'c');
  await storage.chooseOutfit(today, null);
  await storage.rejectOutfit(rejected);

  const entry = (date: string, top: string) => ({ date, garmentIds: [top, 'pants', 'shoes'] });
  expect(await storage.getHistory(DAY)).toEqual({
    worn: [entry('2026-12-16', 'c'), entry('2026-10-18', 'b')],
    passed: [entry('2026-12-16', 'd')],
    rejected: [entry(DAY, 'b'), entry('2025-01-01', 'a')],
  });

  for (const id of ['b', 'd']) await deleteGarment(id);
  expect(await storage.getHistory(DAY)).toEqual({
    worn: [entry('2026-12-16', 'c'), { date: '2026-10-18', garmentIds: ['pants', 'shoes'] }],
    passed: [],
    rejected: [entry('2025-01-01', 'a')],
  });
});

it('counts rejections that matter, and takes all of them back', async () => {
  const [old = ''] = await save('2025-01-01', 'a');
  const [b = '', c = ''] = await save(DAY, 'b', 'c', 'd');
  for (const id of [old, b, c]) await storage.rejectOutfit(id);
  await deleteGarment('c');
  expect(await storage.countRejected()).toBe(2);
  const before = await sql(`SELECT updated_at FROM outfits WHERE id = '${old}'`);
  jest.spyOn(Date, 'now').mockReturnValueOnce(9e12);
  const listener = jest.fn();
  storage.subscribeOutfits(listener);
  await storage.restoreRejected();
  await storage.restoreRejected();
  expect(listener).toHaveBeenCalledTimes(1);
  expect(await storage.countRejected()).toBe(0);
  expect((await storage.getHistory(DAY)).rejected).toEqual([]);
  expect(await tops()).toEqual(['b shown', 'd shown']);
  expect(await sql(`SELECT updated_at FROM outfits WHERE id = '${old}'`)).not.toEqual(before);
});

it('tells listeners about real changes only', async () => {
  const listener = jest.fn();
  const unsubscribe = storage.subscribeOutfits(listener);
  const [a = ''] = await save(DAY, 'a');
  await storage.chooseOutfit(a, null);
  await storage.undoChoice(DAY);
  await storage.undoChoice(DAY);
  await storage.chooseOutfit('unknown', null);
  await storage.rejectOutfit('unknown');
  expect(listener).toHaveBeenCalledTimes(3);
  unsubscribe();
  await storage.rejectOutfit(a);
  expect(listener).toHaveBeenCalledTimes(3);
});

it('makes every change newer than what it changes, also after the clock was set back', async () => {
  const [a = '', b = ''] = await save(DAY, 'a', 'b');
  const versions = () => sql(`SELECT id, MAX(updated_at, COALESCE(deleted_at, 0)) AS at FROM outfits
    UNION ALL SELECT id, MAX(updated_at, COALESCE(deleted_at, 0)) FROM wears ORDER BY id`);
  await sql('UPDATE outfits SET updated_at = 9000000000000');
  await storage.chooseOutfit(a, null);
  await sql('UPDATE wears SET updated_at = 9000000000000');
  await storage.chooseOutfit(b, null);
  await storage.rejectOutfit(a);
  const at = Object.fromEntries((await versions()).map((row) => [row.id, row.at]));
  expect(at[a]).toBe(9000000000003);
  expect(at[b]).toBe(9000000000001);
  expect(Object.values(at)).toContain(9000000000001);
  await storage.restoreRejected();
  await storage.saveDayOutfits(DAY, [], 'replace');
  expect(await versions()).toContainEqual({ id: a, at: 9000000000005 });
});

it('remembers everything offered on a day for "Show others", in order, also what was replaced', async () => {
  await save(DAY, 'a', 'b');
  await storage.saveDayOutfits(DAY, [plan('c')], 'replace');
  await storage.saveDayOutfits(DAY, [plan('a')], 'replace');
  await storage.saveDayOutfits('2026-12-18', [plan('d')], 'replace');
  const names = async () => (await storage.getOffered(DAY)).map((ids) => ids[0]);
  expect(await names()).toEqual(['a', 'b', 'c', 'a']);
  const [last] = await storage.getDayOutfits(DAY);
  await storage.rejectOutfit(last!.id);
  expect(await names()).toEqual(['a', 'b', 'c']);
  // What cannot be worn any more does not count.
  await deleteGarment('b');
  expect(await names()).toEqual(['a', 'c']);
});

it('reads a day past a damaged breakdown and a slot it does not know, and never stores text that is not JSON', async () => {
  const [a = '', b = ''] = await save(DAY, 'a', 'b');
  await expect(sql(`UPDATE outfits SET breakdown = '{not json' WHERE id = '${a}'`)).rejects.toThrow(/json_valid/);
  await sql(`UPDATE outfits SET breakdown = '{"warmth":"hot","taste":null}' WHERE id = '${a}'`);
  await sql(`INSERT INTO outfit_items (outfit_id, slot, garment_id) VALUES ('${b}', 'cape', 'c')`);
  const day = await storage.getDayOutfits(DAY);
  expect(day.map(({ id, breakdown }) => [id, breakdown])).toEqual([
    [a, { warmth: 0, taste: 0, colour: 0, freshness: 0, pattern: 0 }],
    [b, plan('b').breakdown],
  ]);
  expect(day[1]!.items).toEqual(plan('b').items);
});
