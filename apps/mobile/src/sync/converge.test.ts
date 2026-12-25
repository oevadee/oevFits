import type { OutfitPlan } from '@oevfits/core/outfits/types';

import { dump, openApp, type App } from './testing/app';
import { FakeCloud, NetworkError } from './testing/cloud';
import { createPhoneModules, Phone } from './testing/phone';

const mockCurrent = {} as { phone: Phone };
const mockModules: { current?: ReturnType<typeof createPhoneModules>; supabase?: object } = {};

jest.mock('expo-file-system', () => mockModules.current?.fileSystem);
jest.mock('expo-sqlite', () => mockModules.current?.sqlite);
jest.mock('expo-secure-store', () => mockModules.current?.secureStore);
jest.mock('garment-cutout', () => ({}));
jest.mock('expo-constants', () => ({ __esModule: true, default: {} }));
jest.mock('@supabase/supabase-js', () => (mockModules.supabase ??= jest.requireActual('@supabase/supabase-js')));

/** Repeatable randomness (mulberry32). */
function createRandom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (max: number) => Math.floor(next() * max),
    pick: <T>(list: readonly T[]): T | undefined => list[Math.floor(next() * list.length)],
  };
}

const DATES = ['2026-12-15', '2026-12-16', '2026-12-17'];
let clock = 0;

beforeEach(() => {
  clock = 1_700_000_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => {
    clock += 1;
    return clock + (mockCurrent.phone?.skew ?? 0);
  });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  // auth-js waits between its attempts. Here that takes no time, except on the clock.
  const { setTimeout: wait } = globalThis;
  jest.spyOn(globalThis, 'setTimeout').mockImplementation(((task: () => void, delay = 0) => {
    if (delay >= 30_000) return wait(task, delay);
    clock += delay;
    return wait(task, 0);
  }) as typeof setTimeout);
  mockModules.current = createPhoneModules(mockCurrent);
  jest.spyOn(globalThis, 'fetch').mockImplementation(mockModules.current.fetch as typeof fetch);
});
afterEach(() => jest.restoreAllMocks());

/** What the test itself knows about each garment, by the rule that the newest version wins. */
type Known = { version: number; deleted: boolean; note: string };

async function act(app: App, random: ReturnType<typeof createRandom>, known: Map<string, Known>, label: string) {
  const { wardrobe, outfits, ratings } = app;
  const garments = await app.all();
  const garment = random.pick(garments);
  const date = random.pick(DATES) ?? '';
  const remember = async (id: string) => {
    const [row] = await app.rows(`SELECT note, updated_at, deleted_at FROM garments WHERE id = '${id}'`);
    const version = Math.max(Number(row?.updated_at), Number(row?.deleted_at));
    const before = known.get(id);
    if (!before || version >= before.version) known.set(id, { version, deleted: row?.deleted_at !== null, note: String(row?.note) });
  };
  switch (random.int(11)) {
    case 0: case 1:
      return remember((await app.add(label)).id);
    case 2: case 3:
      if (garment && (await wardrobe.updateGarment(garment.id, { note: label }))) await remember(garment.id);
      return;
    case 4:
      if (garment && (await wardrobe.replacePhoto(garment.id, app.photo(label)))) await remember(garment.id);
      return;
    case 5:
      if (!garment || random.next() < 0.5) return;
      await wardrobe.deleteGarment(garment.id);
      return remember(garment.id);
    case 6: {
      const ids = [0, 1].map(() => random.pick(garments)?.id);
      const plan = (id: string): OutfitPlan => ({
        items: [{ slot: 'base', garmentId: id }], score: random.next(), rare: random.next() < 0.5,
        breakdown: { warmth: 1, taste: 0.1, colour: 0.2, freshness: 0.3, pattern: 0.4 },
      });
      await outfits.saveDayOutfits(date, ids.flatMap((id) => (id ? [plan(id)] : [])), random.next() < 0.5 ? 'replace' : 'append');
      return;
    }
    case 7: case 8: {
      const outfit = random.pick(await outfits.getDayOutfits(date));
      if (outfit) await outfits.chooseOutfit(outfit.id, null);
      return;
    }
    case 9: {
      const outfit = random.pick(await outfits.getDayOutfits(date));
      if (random.next() < 0.5) await outfits.undoChoice(date);
      else if (outfit) await outfits.rejectOutfit(outfit.id);
      return;
    }
    default: {
      const day = await ratings.getWornDay(date);
      if (!day) return;
      if (random.next() < 0.2) await ratings.deleteRating(day.wearId);
      else await ratings.saveRating(day.wearId, { look: 3, feel: 4, comfort: 5, warmth: 'right', note: label });
    }
  }
}

async function check(phones: App[], cloud: FakeCloud, known: Map<string, Known>) {
  const [first, second] = phones as [App, App];
  mockCurrent.phone = first.phone;
  const expected = await dump(first);
  const garments = await first.all();
  mockCurrent.phone = second.phone;
  expect(await dump(second)).toEqual(expected);
  for (const app of phones) {
    mockCurrent.phone = app.phone;
    expect(await app.waiting()).toEqual([]);
    expect(await app.rows("SELECT key FROM sync_state WHERE key LIKE 'parked:%' OR key LIKE 'photo:%' OR key = 'unsettled'")).toEqual([]);
    // Every photo is complete, and all its files show the same picture.
    for (const { photo } of await app.all()) {
      const files = app.read(photo);
      expect(files[0]).not.toBeNull();
      expect(new Set(files).size).toBe(1);
    }
    // The wears decide what was chosen.
    expect(await app.rows(`SELECT id FROM outfits WHERE deleted_at IS NULL AND (outcome = 'chosen') <>
      (id IN (SELECT outfit_id FROM wears WHERE deleted_at IS NULL))`)).toEqual([]);
  }
  // No garment is lost, hidden or back from the dead, and each has its newest details.
  const alive = [...known].filter(([, { deleted }]) => !deleted);
  expect(garments.map(({ id }) => id).sort()).toEqual(alive.map(([id]) => id).sort());
  for (const [id, { note }] of alive) expect([id, garments.find((garment) => garment.id === id)?.note]).toEqual([id, note]);
  // The cloud holds the same rows, and exactly the files of the live photos.
  for (const table of ['garments', 'garment_photos', 'outfits', 'wears', 'ratings']) {
    const rows = cloud.rows(table).map(({ id, updated_at }) => `${id} ${updated_at}`);
    expect(rows.sort()).toEqual((expected[table] ?? []).map((row) => `${(row as { id: string }).id} ${(row as { updated_at: number }).updated_at}`).sort());
  }
  const files = cloud.rows('garment_photos').filter((row) => row.deleted_at === null)
    .flatMap((row) => [row.cutout_path, row.thumbnail_path, row.original_path].map((path) => `user-1/${path}`));
  expect([...cloud.objects.keys()].sort()).toEqual(files.sort());
}

async function simulate(seed: number, { skew = 0, steps = 45 } = {}) {
  const random = createRandom(seed);
  const cloud = new FakeCloud();
  cloud.now = () => clock;
  const apps: App[] = [];
  const open = (phone: Phone) => {
    mockCurrent.phone = phone;
    return openApp(phone);
  };
  for (const ahead of [0, skew]) {
    const phone = new Phone(cloud);
    phone.skew = ahead;
    const app = open(phone);
    await app.signIn();
    apps.push(app);
  }
  const known = new Map<string, Known>();
  const isExpected = (error: unknown) => error instanceof NetworkError || /killed|Sync: /.test(String(error));

  for (let step = 0; step < steps; step += 1) {
    const index = random.int(2);
    let app = apps[index] as App;
    mockCurrent.phone = app.phone;
    if (random.next() < 0.65) {
      await act(app, random, known, `label-${step}`);
      continue;
    }
    const fate = random.next();
    let calls = 0;
    const failAt = random.int(25);
    if (fate < 0.35) app.phone.fuse = random.int(400);
    else if (fate < 0.7) {
      const fault = random.pick(['lost-request', 'lost-answer', { status: 503, body: '' }, { status: 429, body: '{}' }] as const) ?? null;
      cloud.fault = () => (++calls >= failAt ? fault : null);
    } else if (fate < 0.8) cloud.expireTokens();
    try {
      await app.sync();
    } catch (error) {
      if (!isExpected(error)) throw error;
    }
    cloud.fault = () => null;
    if (app.phone.isDead || random.next() < 0.1) {
      await app.phone.end();
      app = open(app.phone);
      apps[index] = app;
    }
    app.phone.fuse = Infinity;
  }
  for (const app of [...apps, ...apps, ...apps, ...apps]) {
    mockCurrent.phone = app.phone;
    // Later than the pause that auth-js makes after it could not renew the token.
    clock += 120_000;
    await app.sync();
  }
  await check(apps, cloud, known);
  for (const { phone } of apps) await phone.end();
}

const SEEDS = Number(process.env.SYNC_SEEDS ?? 10);

it.each(Array.from({ length: SEEDS }, (_, seed) => seed))('two phones converge without loss, seed %i', async (seed) => {
  await simulate(seed);
});

it.each(Array.from({ length: SEEDS }, (_, seed) => seed))('also when their clocks differ, seed %i', async (seed) => {
  await simulate(1000 + seed, { skew: seed % 2 ? 3_600_000 : -40 });
});
