import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { dump, openApp, type App } from './testing/app';
import { FakeCloud, type Fault } from './testing/cloud';
import { createPhoneModules, Phone } from './testing/phone';

const mockCurrent = {} as { phone: Phone };
const mockModules: { current?: ReturnType<typeof createPhoneModules>; supabase?: object } = {};

jest.mock('expo-file-system', () => mockModules.current?.fileSystem);
jest.mock('expo-sqlite', () => mockModules.current?.sqlite);
jest.mock('expo-secure-store', () => mockModules.current?.secureStore);
jest.mock('expo-constants', () => ({ __esModule: true, default: {} }));
jest.mock('@supabase/supabase-js', () => (mockModules.supabase ??= jest.requireActual('@supabase/supabase-js')));
jest.mock('garment-cutout', () => mockModules.current?.zip);
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockCurrent.phone.settings.get(key) ?? null,
    setItemSync: (key: string, value: string) => void mockCurrent.phone.settings.set(key, value),
    removeItemSync: (key: string) => mockCurrent.phone.settings.delete(key),
  },
}));

const DAY = 86_400_000;
let cloud: FakeCloud;
let warn: jest.SpyInstance;
let elapsed = 0;

beforeEach(() => {
  cloud = new FakeCloud();
  elapsed = 0;
  const { now } = Date;
  const { setTimeout: wait } = globalThis;
  let last = 0;
  jest.spyOn(Date, 'now').mockImplementation(() => (last = Math.max(now() + elapsed, last + 1)));
  // The pauses of auth-js only pass on the clock.
  jest.spyOn(globalThis, 'setTimeout').mockImplementation(((task: () => void, delay = 0) => {
    if (delay >= 30_000) return wait(task, delay);
    elapsed += delay;
    return wait(task, 0);
  }) as typeof setTimeout);
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockModules.current = createPhoneModules(mockCurrent);
  jest.spyOn(globalThis, 'fetch').mockImplementation(mockModules.current.fetch as typeof fetch);
});
afterEach(() => jest.restoreAllMocks());

/** Makes this phone the one that the mocks act for. */
function use<T extends App>(app: T): T {
  mockCurrent.phone = app.phone;
  return app;
}

async function newPhone(email?: string): Promise<App> {
  const phone = new Phone(cloud);
  mockCurrent.phone = phone;
  const app = openApp(phone);
  expect(await app.signIn(email)).toBe(true);
  return app;
}

const fileNames = () => [...cloud.objects.keys()].map((name) => name.split('/').pop()).sort();
const paths = (garmentId: string, photoId: string) => ({
  cutout_path: `garments/${garmentId}/${photoId}/cutout.webp`,
  thumbnail_path: `garments/${garmentId}/${photoId}/thumbnail.png`,
  original_path: `garments/${garmentId}/${photoId}/original.jpg`,
});
const times = { created_at: 5, updated_at: 5 };
const garmentRow = (id: string) => ({
  ...times, id, name: id, category: 'tshirt', seasons: ['winter'], warmth: 3, pattern: 'solid', colors: [], rain_ok: true,
  status: 'available', note: '',
});
const photoRow = (id: string, garmentId: string) => ({ ...times, id, garment_id: garmentId, ...paths(garmentId, id), width: 9, height: 12 });

it('fills an empty phone, with every photo', async () => {
  const first = await newPhone();
  const garments = [await first.add('a'), await first.add('b'), ...(await Promise.all(['c', 'd', 'e', 'f', 'g'].map((name) => first.add(name))))];
  await first.sync();
  expect(await first.waiting()).toEqual([]);
  expect(cloud.objects.size).toBe(21);
  const before = await dump(first);

  const second = await newPhone();
  await second.sync();
  expect(await dump(second)).toEqual(before);
  for (const { name, photo } of await second.all()) expect(second.read(photo)).toEqual([name, name, name]);
  expect((await second.all()).length).toBe(garments.length);
  expect(await second.waiting()).toEqual([]);
  // Reading its own changes back changes nothing.
  use(first);
  await first.sync();
  expect(await dump(first)).toEqual(before);
});

it('carries the occasions of a garment, and reads a row without them as untagged', async () => {
  const first = await newPhone();
  const added = await first.add('a');
  await first.wardrobe.updateGarment(added.id, { occasions: ['work', 'going-out'] });
  await first.sync();
  expect(cloud.rows('garments')).toEqual([expect.objectContaining({ id: added.id, occasions: ['work', 'going-out'] })]);
  cloud.put('garments', { ...garmentRow('old'), occasions: undefined });
  cloud.put('garment_photos', photoRow('p-old', 'old'));

  const second = await newPhone();
  await second.sync();
  const occasions = Object.fromEntries((await second.all()).map(({ id, occasions: tags }) => [id, tags]));
  expect(occasions).toEqual({ [added.id]: ['work', 'going-out'], old: [] });
});

it('repeats an upload whose answer was lost', async () => {
  const app = await newPhone();
  await app.add('a');
  for (let lost = 1; lost <= 6; lost += 1) {
    let count = 0;
    cloud.fault = ({ method }) => (method === 'POST' && ++count === lost ? 'lost-answer' : null);
    await app.sync().catch((error: unknown) => expect(error).toMatchObject({ failure: 'network' }));
  }
  cloud.fault = () => null;
  await app.sync();
  expect(await app.waiting()).toEqual([]);
  expect(cloud.objects.size).toBe(3);
  expect(cloud.rows('garments')).toHaveLength(1);
  expect(cloud.log.some((line) => line.startsWith('POST /storage') && line.endsWith('400'))).toBe(true);
});

it('keeps what changes while it is being sent', async () => {
  const app = await newPhone();
  const { id } = await app.add('old');
  let isDone = false;
  cloud.fault = async ({ url }) => {
    if (isDone || !url.includes('thumbnail')) return null;
    isDone = true;
    await app.wardrobe.replacePhoto(id, app.photo('new'));
    await app.wardrobe.updateGarment(id, { note: 'changed' });
    return null;
  };
  await app.sync();
  await app.sync();
  expect(await app.waiting()).toEqual([]);
  expect(cloud.rows('garments')).toMatchObject([{ note: 'changed' }]);
  expect(cloud.rows('garment_photos').filter((row) => row.deleted_at === null)).toHaveLength(1);
  expect([...cloud.objects.values()].map(String).sort()).toEqual(['new cutout', 'new original', 'new thumbnail']);

  const other = await newPhone();
  await other.sync();
  expect((await other.all()).map(({ photo }) => other.read(photo))).toEqual([['new', 'new', 'new']]);
});

it('sends a photo without a file that is gone, and says so on the other phone', async () => {
  const app = await newPhone();
  const { photo } = await app.add('a');
  rmSync(join(app.phone.root, 'Documents', photo.originalPath));
  await app.sync();
  expect(await app.waiting()).toEqual([]);
  expect(fileNames()).toEqual(['cutout.webp', 'thumbnail.png']);

  const other = await newPhone();
  await other.sync();
  expect(other.read(photo)).toEqual(['a', 'a', null]);
  expect(await other.wardrobe.getMissingPhotoCount()).toBe(1);
  // It does not ask for it every time.
  cloud.log.length = 0;
  await other.sync();
  expect(cloud.log.filter((line) => line.includes('storage'))).toEqual([]);
});

it('brings back a file that was lost on this phone', async () => {
  const app = await newPhone();
  const { photo } = await app.add('a');
  await app.sync();
  rmSync(join(app.phone.root, 'Documents', 'garments'), { recursive: true });
  await app.sync();
  expect(app.read(photo)).toEqual(['a', 'a', 'a']);
});

it('still sends the rows when there is no room for photos', async () => {
  const app = await newPhone();
  const { id } = await app.add('a');
  await app.outfits.saveDayOutfits('2026-12-17', [{
    items: [{ slot: 'base', garmentId: id }], score: 1, rare: false,
    breakdown: { warmth: 1, taste: 1, colour: 1, freshness: 1, pattern: 1 },
  }], 'append');
  cloud.hasRoom = false;
  expect((await app.sync()).isFull).toBe(true);
  expect(cloud.rows('garments')).toHaveLength(1);
  expect(cloud.rows('outfits')).toHaveLength(1);
  expect((await app.waiting()).map((row) => row.kind)).toEqual(['garment_photos']);

  // Another phone shows the garment all the same, and gets the photo later.
  const other = await newPhone();
  await other.sync();
  expect((await other.all()).map(({ name }) => name)).toEqual(['a']);
  expect(await other.wardrobe.getMissingPhotoCount()).toBe(3);
  cloud.hasRoom = true;
  use(app);
  expect((await app.sync()).isFull).toBe(false);
  expect(await app.waiting()).toEqual([]);
  use(other);
  await other.sync();
  expect((await other.all()).map(({ photo }) => other.read(photo))).toEqual([['a', 'a', 'a']]);
  expect(await other.wardrobe.getMissingPhotoCount()).toBe(0);
  expect(cloud.rows('garment_photos')).toHaveLength(1);
});

it('sets a refused row aside, and sends the others', async () => {
  const app = await newPhone();
  const bad = await app.add('bad');
  await app.add('good');
  await app.wardrobe.updateGarment(bad.id, { note: 'unsupported' });
  cloud.fault = ({ body }) =>
    body.includes('unsupported') ? { status: 400, body: '{"code":"22P05","message":"unsupported Unicode escape sequence"}' } : null;
  await app.sync();
  expect(cloud.rows('garments').map(({ name }) => name)).toEqual(['good']);
  expect(await app.rows('SELECT row_id, attempts, next_at > 0 AS later FROM outbox')).toEqual([{ row_id: bad.id, attempts: 1, later: 1 }]);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('refused a row of garments'));
  const tries = cloud.log.filter((line) => line.startsWith('POST /rest/v1/garments')).length;
  await app.sync();
  expect(cloud.log.filter((line) => line.startsWith('POST /rest/v1/garments'))).toHaveLength(tries);
  // A change is a new chance.
  await app.wardrobe.updateGarment(bad.id, { note: 'fine' });
  await app.sync();
  expect(await app.waiting()).toEqual([]);
});

describe('the sign-in', () => {
  it('is renewed when the token has expired, also halfway', async () => {
    const app = await newPhone();
    await app.add('a');
    let count = 0;
    cloud.fault = () => {
      if (++count % 3 === 0) cloud.expireTokens();
      return null;
    };
    await app.sync();
    expect(await app.waiting()).toEqual([]);
    expect(cloud.objects.size).toBe(3);
    elapsed += 3 * 3_600_000;
    await app.sync();
  });

  it.each<[string, Fault]>([
    ['no connection', 'lost-request'], ['a lost answer', 'lost-answer'], ['a paused project', { status: 540, body: '{"code":"paused"}' }],
    ['too many requests', { status: 429, body: '{"error_code":"over_request_rate_limit"}' }],
    ['the page of a wifi', { status: 403, body: '<html>' }],
  ])('survives %s while the token is renewed', async (_, fault) => {
    const app = await newPhone();
    elapsed += 2 * 3_600_000;
    cloud.fault = ({ url }) => (url.includes('refresh_token') ? fault : null);
    await expect(app.sync()).rejects.toMatchObject({ failure: 'network' });
    cloud.fault = () => null;
    elapsed += 120_000;
    await app.sync();
  });

  it('ends when the cloud says no', async () => {
    const app = await newPhone();
    await app.add('a');
    elapsed += 2 * 3_600_000;
    cloud.refreshTokens.clear();
    await expect(app.sync()).rejects.toMatchObject({ failure: 'signed-out' });
    await expect(app.sync()).rejects.toMatchObject({ failure: 'signed-out' });
    expect(await app.all()).toHaveLength(1);
    expect(cloud.rows('garments')).toEqual([]);
  });
});

describe('rows from the cloud', () => {
  it('are checked, and one bad row does not stop the others', async () => {
    cloud.put('garments', garmentRow('good'));
    cloud.put('garments', garmentRow('../../evil'));
    cloud.put('garments', { ...garmentRow('late'), updated_at: 1e15 });
    cloud.put('garment_photos', { ...photoRow('p1', 'good'), original_path: 'garments/good/p1/../../../oevfits.db' });
    cloud.put('garment_photos', { ...photoRow('p2', 'good'), cutout_path: 'garments/other/p2/cutout.webp' });
    cloud.put('garment_photos', { ...photoRow('p3', 'good'), thumbnail_path: 'garments/good/p3/original.jpg' });
    cloud.put('garment_photos', { ...photoRow('p4', 'good'), width: 0 });
    cloud.put('outfits', { ...times, id: 'o', date: '2026-12-17', position: 0, outcome: 'shown', score: 1, breakdown: {}, rare: false, items: [] });
    cloud.put('ratings', { ...times, id: 'r', wear_id: 'w', look: 9, feel: 1, comfort: 1, warmth: 'right', note: '' });
    cloud.put('garments', garmentRow('last'));
    const app = await newPhone();
    await app.sync();
    expect((await app.all()).map(({ id }) => id).sort()).toEqual(['good', 'last']);
    expect(await app.rows("SELECT id FROM garment_photos WHERE id NOT LIKE 'standin%'")).toEqual([]);
    expect(await app.rows('SELECT id FROM outfits UNION ALL SELECT id FROM ratings')).toEqual([]);
    expect(warn.mock.calls.flat()).toEqual(expect.arrayContaining([
      'Sync: skipped 2 unreadable rows of garments', 'Sync: skipped 4 unreadable rows of garment_photos',
    ]));
  });

  it.each(['ON', 'OFF'])('wait for what they refer to, with foreign keys %s', async (pragma) => {
    const app = await newPhone();
    await app.rows(`PRAGMA foreign_keys = ${pragma}`);
    cloud.put('garment_photos', photoRow('p', 'g'));
    cloud.put('outfits', {
      ...times, id: 'o', date: '2026-12-17', position: 0, outcome: 'chosen', score: 1, breakdown: {}, rare: false,
      items: [{ slot: 'base', garmentId: 'g' }],
    });
    cloud.put('wears', { ...times, id: 'w', date: '2026-12-17', outfit_id: 'o', weather: null });
    cloud.put('ratings', { ...times, id: 'r', wear_id: 'w', look: 1, feel: 2, comfort: 3, warmth: 'hot', note: 'late' });
    await app.sync();
    expect(await app.rows('SELECT id FROM outfits UNION ALL SELECT id FROM wears UNION ALL SELECT id FROM garment_photos')).toEqual([]);
    cloud.put('garments', garmentRow('g'));
    await app.sync();
    expect(await app.ratings.getWornDay('2026-12-17')).toMatchObject({ outfit: { items: [{ garmentId: 'g' }] }, rating: { note: 'late' } });
    expect((await app.all()).map(({ photo }) => photo.width)).toEqual([9]);
    expect(await app.waiting()).toEqual([]);
  });

  it('that were set aside and damaged since are dropped, and the others still wait', async () => {
    const app = await newPhone();
    const outfit = {
      ...times, id: 'o', date: '2026-12-17', position: 0, outcome: 'chosen', score: 1, breakdown: {}, rare: false,
      items: [{ slot: 'base', garmentId: 'g' }],
    };
    cloud.put('wears', { ...times, id: 'w', date: '2026-12-17', outfit_id: 'o', weather: null });
    await app.sync();
    const parked = "SELECT key FROM sync_state WHERE key LIKE 'parked:%' ORDER BY key";
    expect(await app.rows(parked)).toEqual([{ key: 'parked:wears:w' }]);
    await app.rows(`INSERT INTO sync_state (key, value) VALUES
      ('parked:garments:cut', '{"row":{"id":"cut"'), ('parked:outfits:none', 'null'),
      ('parked:wears:evil', '{"row":{"id":"../evil","created_at":5,"updated_at":5,"deleted_at":null},"items":[]}')`);
    await app.sync();
    expect(await app.rows(parked)).toEqual([{ key: 'parked:wears:w' }]);
    expect(warn.mock.calls.flat()).toEqual(expect.arrayContaining([
      'Sync: dropped 1 unreadable parked rows of garments', 'Sync: dropped 1 unreadable parked rows of outfits',
      'Sync: dropped 1 unreadable parked rows of wears',
    ]));
    cloud.put('garments', garmentRow('g'));
    cloud.put('outfits', outfit);
    await app.sync();
    expect(await app.rows(parked)).toEqual([]);
    expect(await app.rows('SELECT id, outfit_id FROM wears')).toEqual([{ id: 'w', outfit_id: 'o' }]);
  });

  it('are found within a week when a read has missed them, and sent again when the cloud lost them', async () => {
    const app = await newPhone();
    const { id } = await app.add('a');
    await app.sync();
    // Saved at the same moment, with a lower rev, but visible only later.
    cloud.put('garments', garmentRow('skipped'), 'user-1', 0.5);
    cloud.tables.get('garments')?.delete(`user-1/${id}`);
    await app.sync();
    expect(await app.all()).toHaveLength(1);
    elapsed += 8 * DAY;
    await app.sync();
    expect((await app.all()).map(({ name }) => name).sort()).toEqual(['a', 'skipped']);
    await app.sync();
    expect(cloud.rows('garments').map(({ name }) => name).sort()).toEqual(['a', 'skipped']);
  });
});

it('keeps the later of two choices for a day, and its rating', async () => {
  const choose = async (app: App, name: string) => {
    // eslint-disable-next-line react-hooks/rules-of-hooks -- It is no hook.
    use(app);
    const { id } = await app.add(name);
    const [outfit] = await app.outfits.saveDayOutfits('2026-12-17', [{
      items: [{ slot: 'base', garmentId: id }], score: 1, rare: false,
      breakdown: { warmth: 1, taste: 1, colour: 1, freshness: 1, pattern: 1 },
    }], 'append');
    await app.outfits.chooseOutfit(outfit?.id ?? '', null);
    const day = await app.ratings.getWornDay('2026-12-17');
    await app.ratings.saveRating(day?.wearId ?? '', { look: 5, feel: 5, comfort: 5, warmth: 'right', note: name });
    return id;
  };
  const [first, second] = [await newPhone(), await newPhone()];
  await choose(first, 'early');
  const late = await choose(second, 'late');
  for (const app of [first, second, first, second]) await use(app).sync();
  for (const app of [first, second]) {
    expect(await use(app).ratings.getWornDay('2026-12-17')).toMatchObject({ outfit: { items: [{ garmentId: late }] }, rating: { note: 'late' } });
    expect((await app.outfits.getDayOutfits('2026-12-17')).map(({ outcome }) => outcome).sort()).toEqual(['chosen', 'shown']);
  }
});

it('joins a phone that was restored from a backup with what is in the cloud', async () => {
  const old = await newPhone();
  const [a, b, c] = [await old.add('a'), await old.add('b'), await old.add('c')];
  await old.sync();
  const backup = await old.wardrobe.exportBackup();
  await old.wardrobe.updateGarment(a.id, { note: 'after the backup' });
  await old.wardrobe.deleteGarment(b.id);
  await old.wardrobe.replacePhoto(c.id, old.photo('newer'));
  await old.add('d');
  await old.sync();

  const phone = new Phone(cloud);
  mockCurrent.phone = phone;
  const restored = openApp(phone);
  const preview = await restored.wardrobe.inspectBackup(backup.uri);
  expect(await restored.wardrobe.restoreBackup(preview)).toMatchObject({ added: 3, failed: 0 });
  expect(await restored.signIn()).toBe(true);
  await restored.sync();
  const garments = await restored.all();
  expect(garments.map(({ name }) => name).sort()).toEqual(['a', 'c', 'd']);
  expect(garments.find(({ id }) => id === a.id)?.note).toBe('after the backup');
  for (const { photo } of garments) expect(restored.read(photo)).not.toContain(null);
  use(old);
  await old.sync();
  const seen = await dump(old);
  use(restored);
  await restored.sync();
  expect(await dump(restored)).toEqual(seen);
  expect(cloud.objects.size).toBe(9);
});

describe('another account', () => {
  it('gets everything when it is empty', async () => {
    const app = await newPhone();
    const { photo } = await app.add('a');
    await app.sync();
    expect(await app.signIn('other@example.com')).toBe(true);
    await app.sync();
    expect(cloud.rows('garments', 'user-2')).toHaveLength(1);
    expect(cloud.objects.has(`user-2/${photo.cutoutPath}`)).toBe(true);
    expect(cloud.rows('garments', 'user-1')).toHaveLength(1);
  });

  it('is never mixed with the wardrobe on the phone', async () => {
    const other = await newPhone('other@example.com');
    await other.add('theirs');
    await other.sync();
    const app = await newPhone();
    await app.add('mine');
    await app.sync();
    await app.add('waiting');
    const before = [await dump(app), await app.rows('SELECT * FROM outbox')];
    expect(await app.signIn('other@example.com')).toBe(false);
    await expect(app.sync()).rejects.toThrow('another account');
    expect([await dump(app), await app.rows('SELECT * FROM outbox')]).toEqual(before);
    expect(cloud.rows('garments', 'user-2').map(({ name }) => name)).toEqual(['theirs']);
    // Back to the first one, nothing has to be sent twice.
    expect(await app.signIn()).toBe(true);
    await app.sync();
    expect(cloud.rows('garments')).toHaveLength(2);
  });

  it('may fill a phone without clothes', async () => {
    const other = await newPhone('other@example.com');
    await other.add('theirs');
    await other.sync();
    const app = await newPhone();
    await app.sync();
    expect(await app.signIn('other@example.com')).toBe(true);
    await app.sync();
    expect((await app.all()).map(({ name }) => name)).toEqual(['theirs']);
  });
});

it('leaves photos in the cloud while the phone is full, and does not call them lost', async () => {
  const first = await newPhone();
  await first.add('a');
  await first.sync();
  const app = await newPhone();
  app.phone.freeBytes = 1e6;
  expect((await app.sync()).isFull).toBe(true);
  expect(await app.all()).toHaveLength(1);
  expect(await app.wardrobe.getMissingPhotoCount()).toBe(0);
  app.phone.freeBytes = 1e10;
  await app.sync();
  expect((await app.all()).map(({ photo }) => app.read(photo))).toEqual([['a', 'a', 'a']]);
});

it('stops where it is told to, and goes on from there', async () => {
  const first = await newPhone();
  await first.add('a');
  await first.add('b');
  await first.sync();
  const app = await newPhone();
  for (let limit = 1; limit < 14; limit += 1) {
    let count = 0;
    await app.sync(() => {
      if (++count > limit) throw new app.CloudError('stopped');
    }).catch((error: unknown) => expect(error).toMatchObject({ failure: 'stopped' }));
  }
  await app.sync();
  expect((await app.all()).map(({ photo }) => app.read(photo)[2]).sort()).toEqual(['a', 'b']);
});

describe('a photo that was replaced after the backup', () => {
  async function replaceAfterBackup() {
    const first = await newPhone();
    const { id } = await first.add('old');
    await first.sync();
    const { uri } = await first.wardrobe.exportBackup();
    await first.wardrobe.replacePhoto(id, first.photo('new'));
    await first.sync();
    return uri;
  }
  const restore = async (app: App, uri: string) =>
    app.wardrobe.restoreBackup(await app.wardrobe.inspectBackup(uri));
  const photosOn = async (app: App) => (await app.all()).map(({ photo }) => app.read(photo));

  it('survives restoring the backup on an empty phone before signing in', async () => {
    const uri = await replaceAfterBackup();
    const phone = new Phone(cloud);
    const app = use(openApp(phone));
    await restore(app, uri);
    await app.signIn();
    await app.sync();
    await app.sync();
    expect(await photosOn(app)).toEqual([['new', 'new', 'new']]);
    expect(cloud.objects.size).toBe(3);
  });

  it('survives restoring the backup while it is still arriving', async () => {
    const uri = await replaceAfterBackup();
    const app = await newPhone();
    app.phone.freeBytes = 1;
    await app.sync();
    await restore(app, uri);
    app.phone.freeBytes = 1e10;
    await app.sync();
    expect(await photosOn(app)).toEqual([['new', 'new', 'new']]);
  });
});

describe('the photo in the cloud stays until its replacement is there', () => {
  const covered = () => new Set(cloud.rows('garment_photos').filter((row) => row.deleted_at === null).map((row) => row.garment_id)).size;

  it('when there is no room', async () => {
    const app = await newPhone();
    const { id } = await app.add('a');
    await app.sync();
    await app.wardrobe.replacePhoto(id, app.photo('b'));
    cloud.hasRoom = false;
    await app.sync();
    expect([covered(), cloud.objects.size]).toEqual([1, 3]);
    cloud.hasRoom = true;
    await app.sync();
    expect([covered(), cloud.objects.size, await app.waiting()]).toEqual([1, 3, []]);
  });

  it('when syncing ends after the first round', async () => {
    const app = await newPhone();
    for (let i = 0; i < 8; i += 1) await app.add(`a${i}`);
    await app.sync();
    for (const { id } of await app.all()) await app.wardrobe.replacePhoto(id, app.photo('b'));
    let count = 0;
    cloud.fault = ({ method, url }) =>
      method === 'POST' && url.includes('/rest/v1/garment_photos') && ++count > 1 ? 'lost-request' : null;
    await app.sync().catch(() => {});
    expect(covered()).toBe(8);
    cloud.fault = () => null;
    await app.sync();
    expect([covered(), cloud.objects.size, await app.waiting()]).toEqual([8, 24, []]);
  });
});

it('leaves a garment with a category from a newer app alone', async () => {
  const app = await newPhone();
  await app.add('a');
  await app.sync();
  const [row] = cloud.rows('garments');
  cloud.put('garments', { ...row, category: 'scarf', updated_at: Number(row!.updated_at) + 5 } as never);
  await app.sync();
  await app.sync();
  expect(await app.all()).toHaveLength(1);
  expect(cloud.rows('garments')[0]!.category).toBe('scarf');
});

it('a new photo is the newest, also after the clock went back', async () => {
  const app = await newPhone();
  const { id } = await app.add('a');
  elapsed += 60_000;
  await app.wardrobe.replacePhoto(id, app.photo('b'));
  jest.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
  await app.wardrobe.replacePhoto(id, app.photo('c'));
  const rows = (await app.rows('SELECT updated_at, deleted_at FROM garment_photos ORDER BY updated_at')) as { deleted_at: number | null }[];
  expect(rows.map(({ deleted_at }) => deleted_at === null)).toEqual([false, false, true]);
});

describe('settings of the account', () => {
  type Stores = {
    count: typeof import('@/outfits/today/count');
    locks: typeof import('@/outfits/lock/store');
    categories: typeof import('@/profile/categories');
    name: typeof import('@/profile/name');
    occasions: typeof import('@/profile/occasions');
  };
  /** The settings modules of the app that was opened last. */
  const stores = (): Stores => ({
    count: require('@/outfits/today/count') as Stores['count'],
    locks: require('@/outfits/lock/store') as Stores['locks'],
    categories: require('@/profile/categories') as Stores['categories'],
    name: require('@/profile/name') as Stores['name'],
    occasions: require('@/profile/occasions') as Stores['occasions'],
  });

  it('follow the account to another phone, and the newest change wins', async () => {
    const first = await newPhone();
    const one = stores();
    one.count.setOutfitCount(5);
    one.locks.lockIn({ id: 'shoe', category: 'shoes' });
    await first.sync();
    expect(cloud.rows('profiles')).toEqual([
      expect.objectContaining({ id: 'me', outfit_count: 5, locked: [{ id: 'shoe', slot: 'shoes' }] }),
    ]);

    const second = await newPhone();
    const two = stores();
    expect(two.count.getOutfitCount()).toBe(4);
    await second.sync();
    expect(two.count.getOutfitCount()).toBe(5);
    expect(two.locks.getLocks()).toEqual([{ id: 'shoe', slot: 'shoes' }]);

    // A later change on the second phone goes back to the first.
    two.count.setOutfitCount(3);
    two.locks.unlockAll();
    await second.sync();
    use(first);
    await first.sync();
    expect(one.count.getOutfitCount()).toBe(3);
    expect(one.locks.getLocks()).toEqual([]);
  });

  it('the categories follow the account, the name in the cloud is left alone, and categories of a newer app stay on', async () => {
    const first = await newPhone();
    const one = stores();
    one.categories.setCategories(['dress', 'top', 'heels']);
    one.occasions.setOccasionsEnabled(true);
    await first.sync();
    const sent = cloud.rows('profiles')[0]!;
    expect(sent).toMatchObject({ display_name: '', categories: ['top', 'dress', 'heels'], occasions_enabled: true });
    // The name comes from any oev app, through save_profile.
    cloud.put('profiles', { ...sent, display_name: 'Sam' });

    // A newer app on another phone knows a category that this one does not.
    const second = await newPhone();
    const two = stores();
    expect(two.categories.getChosenCategories()).toBeNull();
    await second.sync();
    expect(two.occasions.getOccasionsEnabled()).toBe(true);
    expect(two.categories.getChosenCategories()).toEqual(['top', 'dress', 'heels']);
    const row = cloud.rows('profiles')[0]!;
    cloud.put('profiles', { ...row, categories: ['top', 'dress', 'heels', 'kimono'], updated_at: Number(row.updated_at) + 1 });
    await second.sync();
    two.categories.toggleCategory('skirt', true);
    await second.sync();
    expect(cloud.rows('profiles')[0]!.categories).toEqual(['top', 'dress', 'skirt', 'heels', 'kimono']);
    expect(cloud.rows('profiles')[0]!.display_name).toBe('Sam');
  });

  it('a name of an older version stays until the phone goes to another account', async () => {
    const app = await newPhone();
    app.phone.settings.set('profile.name', ' Sam ');
    const { name } = stores();
    await app.sync();
    expect(name.legacyName()).toBe('Sam');
    await app.signIn('other@example.com');
    expect(name.legacyName()).toBeNull();
  });

  it('a phone that changed nothing sends nothing', async () => {
    const first = await newPhone();
    stores().count.setOutfitCount(5);
    await first.sync();
    const before = cloud.rows('profiles')[0]!.rev;
    await first.sync();
    expect(cloud.rows('profiles')[0]!.rev).toBe(before);
  });
});
