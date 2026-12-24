import type { AppStateStatus } from 'react-native';

import { PROFILE_KEY } from '@/db/kv';

import { openApp, URL_AND_KEY, type App } from './testing/app';
import { FakeCloud } from './testing/cloud';
import { createPhoneModules, Phone } from './testing/phone';

const mockCurrent = {} as { phone: Phone };
const mockModules: { current?: ReturnType<typeof createPhoneModules>; supabase?: object } = {};
const mockAppState = {
  currentState: 'active' as AppStateStatus,
  listeners: [] as ((state: AppStateStatus) => void)[],
  addEventListener(_: string, listener: (state: AppStateStatus) => void) {
    mockAppState.listeners.push(listener);
    return { remove() {} };
  },
};

jest.mock('expo-file-system', () => mockModules.current?.fileSystem);
jest.mock('expo-sqlite', () => mockModules.current?.sqlite);
jest.mock('expo-secure-store', () => mockModules.current?.secureStore);
jest.mock('expo-network', () => mockModules.current?.network);
jest.mock('garment-cutout', () => mockModules.current?.zip);
jest.mock('expo-constants', () => ({ __esModule: true, default: {} }));
jest.mock('react-native/Libraries/AppState/AppState', () => ({ __esModule: true, default: mockAppState }));
jest.mock('@supabase/supabase-js', () => (mockModules.supabase ??= jest.requireActual('@supabase/supabase-js')));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockCurrent.phone.settings.get(key) ?? null,
    setItemSync: (key: string, value: string) => void mockCurrent.phone.settings.set(key, value),
    removeItemSync: (key: string) => void mockCurrent.phone.settings.delete(key),
  },
}));

// Hours pass in some of these, in many small steps. That takes a while on a busy machine.
jest.setTimeout(30_000);

const SECOND = 1000;
let cloud: FakeCloud;
let app: App;
let sync: typeof import('./index');

/** Lets time pass, and whatever happens in it come to an end. */
async function pass(ms = 0): Promise<void> {
  // In slices, because reading an answer takes real turns of the event loop.
  for (const slice of [...Array.from({ length: 20 }, () => ms / 20), 0, 0, 0]) {
    await jest.advanceTimersByTimeAsync(slice);
    for (let turn = 0; turn < 20; turn += 1) {
      await new Promise((resolve) => setImmediate(resolve));
      await jest.advanceTimersByTimeAsync(0);
    }
  }
}

function open(phone: Phone): void {
  mockCurrent.phone = phone;
  mockAppState.listeners = [];
  mockAppState.currentState = 'active';
  app = openApp(phone);
  sync = require('./index') as typeof import('./index');
}

function setAppState(state: AppStateStatus): void {
  mockAppState.currentState = state;
  for (const listener of mockAppState.listeners) listener(state);
}

function setOnline(phone: Phone, isConnected: boolean): void {
  phone.isOnline = isConnected;
  for (const listener of phone.onNetwork) listener({ isConnected });
}

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
  [process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY] = URL_AND_KEY;
  cloud = new FakeCloud();
  mockModules.current = createPhoneModules(mockCurrent);
  jest.spyOn(globalThis, 'fetch').mockImplementation(mockModules.current.fetch as typeof fetch);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  open(new Phone(cloud));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function startSignedIn(): Promise<void> {
  sync.startSync();
  await pass();
  expect(await sync.signIn(' me@example.com ', 'secret')).toBe('ok');
  await pass();
}

it('does nothing without cloud settings', async () => {
  delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  sync.startSync();
  await pass();
  await sync.syncNow();
  await sync.signOut();
  expect(await sync.signIn('me@example.com', 'secret')).toBe('unavailable');
  await app.add('a');
  await pass(60 * SECOND);
  expect(sync.getSyncStatus()).toMatchObject({ configured: false, email: null, problem: null });
  expect(jest.getTimerCount()).toBe(0);
  expect(cloud.log).toEqual([]);
});

it('asks for a link to the web app when the password is forgotten', async () => {
  sync.startSync();
  await pass();
  expect(await sync.resetPassword(' me@example.com ')).toBe('sent');
  expect(cloud.resetLinks).toEqual(['https://oev-fits.vercel.app']);
  expect(sync.getSyncStatus().email).toBeNull();
});

it('waits for the sign-in, then sends everything, and each later change after a few seconds', async () => {
  await app.add('a');
  sync.startSync();
  await pass(60 * SECOND);
  expect(sync.getSyncStatus()).toEqual({
    configured: true, checked: true, email: null, userId: null, knownEmail: null, running: false, waiting: 2, downloading: 0, lastSyncedAt: null, problem: null,
  });
  expect(cloud.log).toEqual([]);
  expect(await sync.signIn('me@example.com', 'wrong')).toBe('wrong-password');

  await startSignedIn();
  expect(sync.getSyncStatus()).toMatchObject({ email: 'me@example.com', running: false, waiting: 0, problem: null });
  expect(sync.getSyncStatus().lastSyncedAt).not.toBeNull();
  expect(cloud.rows('garments')).toHaveLength(1);

  await app.add('b');
  await pass(3 * SECOND);
  expect(sync.getSyncStatus().waiting).toBe(2);
  expect(cloud.rows('garments')).toHaveLength(1);
  await pass(2 * SECOND);
  expect(sync.getSyncStatus().waiting).toBe(0);
  expect(cloud.rows('garments')).toHaveLength(2);
  // Nothing goes on by itself.
  expect(jest.getTimerCount()).toBe(0);
});

it('runs once at a time, and again for a change during a run', async () => {
  await startSignedIn();
  let isDone = false;
  let open = 0;
  cloud.fault = async () => {
    expect(++open).toBe(1);
    await new Promise((resolve) => setImmediate(resolve));
    if (!isDone) await app.add('during');
    isDone = true;
    open -= 1;
    return null;
  };
  await Promise.all([sync.syncNow(), sync.syncNow()]);
  await pass();
  expect(sync.getSyncStatus()).toMatchObject({ waiting: 0, running: false });
  expect(cloud.rows('garments')).toHaveLength(1);
});

it('goes on when the network returns', async () => {
  await startSignedIn();
  setOnline(app.phone, false);
  await app.add('a');
  await pass(60 * SECOND);
  expect(sync.getSyncStatus()).toMatchObject({ problem: 'offline', waiting: 2, email: 'me@example.com' });
  expect(jest.getTimerCount()).toBe(0);
  setOnline(app.phone, true);
  await pass();
  expect(sync.getSyncStatus()).toMatchObject({ problem: null, waiting: 0 });
});

it('keeps the account while a start without network cannot renew the token', async () => {
  await startSignedIn();
  const { phone } = app;
  let hasEnded = false;
  void phone.end().then(() => { hasEnded = true; });
  while (!hasEnded) await pass(1);
  jest.setSystemTime(Date.now() + 3 * 3_600_000);
  phone.isOnline = false;
  open(phone);
  sync.startSync();
  await pass(60 * SECOND);
  expect(sync.getSyncStatus()).toMatchObject({ email: 'me@example.com', problem: 'offline' });
  setOnline(phone, true);
  await pass(5 * 60 * SECOND);
  expect(sync.getSyncStatus()).toMatchObject({ email: 'me@example.com', problem: null });
});

it('tells a paused project from a lost request, and tries less and less often', async () => {
  // Attempts are spread at random. By chance, one could be under way just when the test looks.
  jest.spyOn(Math, 'random').mockReturnValue(0.5);
  await startSignedIn();
  cloud.fault = () => 'lost-request';
  await sync.syncNow();
  expect(sync.getSyncStatus().problem).toBe('offline');
  await pass(6 * SECOND);
  expect(sync.getSyncStatus().problem).toBe('unavailable');
  let count = 0;
  cloud.fault = () => {
    count += 1;
    return { status: 540, body: '' };
  };
  await pass(3600 * SECOND);
  expect(count).toBeLessThan(20);
  expect(sync.getSyncStatus()).toMatchObject({ problem: 'unavailable', running: false });
  cloud.fault = () => null;
  await pass(16 * 60 * SECOND);
  expect(sync.getSyncStatus().problem).toBeNull();
});

it('has no timers in the background, and stops a run there', async () => {
  await startSignedIn();
  await app.add('a');
  await pass();
  setAppState('background');
  expect(jest.getTimerCount()).toBe(0);
  await pass(3600 * SECOND);
  expect(cloud.rows('garments')).toEqual([]);

  cloud.fault = ({ url }) => {
    if (url.includes('cutout')) setAppState('background');
    return null;
  };
  setAppState('active');
  await pass();
  expect(sync.getSyncStatus()).toMatchObject({ running: false, waiting: 1, problem: null });
  expect(cloud.objects.size).toBe(1);
  expect(jest.getTimerCount()).toBe(0);
  cloud.fault = () => null;
  setAppState('active');
  await pass();
  expect(sync.getSyncStatus().waiting).toBe(0);
});

it('says when the cloud refuses something, and tries that again by hand', async () => {
  await startSignedIn();
  cloud.fault = ({ body }) => (body.includes('poison') ? { status: 400, body: '{"code":"22P05"}' } : null);
  await app.add('poison');
  await pass(5 * SECOND);
  // The files of its photo say the same.
  expect(sync.getSyncStatus()).toMatchObject({ problem: 'refused', waiting: 2 });
  cloud.fault = () => null;
  await sync.syncNow();
  expect(sync.getSyncStatus()).toMatchObject({ problem: null, waiting: 0 });
});

it('says when the sign-in has ended, and goes on after a new one', async () => {
  await startSignedIn();
  cloud.refreshTokens.clear();
  cloud.expireTokens();
  await app.add('a');
  await pass(5 * SECOND);
  expect(sync.getSyncStatus()).toMatchObject({ problem: 'signed-out', email: null, waiting: 2 });
  await startSignedIn();
  expect(sync.getSyncStatus()).toMatchObject({ problem: null, email: 'me@example.com', waiting: 0 });
});

it('keeps everything on the phone after signing out, also without network', async () => {
  await startSignedIn();
  await app.add('a');
  app.phone.isOnline = false;
  await sync.signOut();
  expect(sync.getSyncStatus()).toMatchObject({ email: null, problem: null, waiting: 2 });
  expect([...app.phone.keychain]).toEqual([]);
  app.phone.isOnline = true;
  await pass(60 * SECOND);
  expect(cloud.rows('garments')).toEqual([]);
  expect(await app.all()).toHaveLength(1);
});

it('starts no run before sign-ins that overlap have all finished', async () => {
  await app.add('a');
  sync.startSync();
  await pass();
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  let signIns = 0;
  cloud.fault = async ({ url }) => {
    if (url.includes('grant_type=password') && ++signIns === 1) await held;
    return null;
  };
  const first = sync.signIn('me@example.com', 'secret');
  await pass();
  // The second is done while the first still waits for an answer.
  expect(await sync.signIn('me@example.com', 'secret')).toBe('ok');
  await pass(60 * SECOND);
  expect(cloud.rows('garments')).toEqual([]);
  release();
  expect(await first).toBe('ok');
  await pass();
  expect(cloud.rows('garments')).toHaveLength(1);
  expect(sync.getSyncStatus()).toMatchObject({ email: 'me@example.com', waiting: 0 });
});

it('refuses an account that holds another wardrobe', async () => {
  cloud.put('garments', { id: 'theirs' }, 'user-2');
  await app.add('a');
  await startSignedIn();
  await sync.signOut();
  expect(await sync.signIn('other@example.com', 'secret')).toBe('other-account');
  await pass(60 * SECOND);
  expect(sync.getSyncStatus()).toMatchObject({ email: null });
  expect(cloud.rows('garments', 'user-2')).toHaveLength(1);
  expect(await app.all()).toHaveLength(1);
});

it('tells the app about what arrives', async () => {
  await startSignedIn();
  cloud.put('garments', {
    id: 'g', created_at: 1, updated_at: 1, name: 'new', category: 'tshirt', seasons: [], warmth: 3, pattern: 'solid',
    colors: [], rain_ok: false, status: 'available', note: '',
  });
  const listener = jest.fn();
  app.wardrobe.subscribe(listener);
  await sync.syncNow();
  expect(listener).toHaveBeenCalled();
  expect((await app.all()).map(({ name }) => name)).toEqual(['new']);
  await pass();
  expect(jest.getTimerCount()).toBe(0);
});

it('tries again after a new install when the kept sign-in cannot be renewed at first', async () => {
  await startSignedIn();
  await app.add('a');
  await pass(10 * SECOND);
  expect(cloud.rows('garments')).toHaveLength(1);
  const { keychain } = app.phone;
  setAppState('background');

  const phone = new Phone(cloud);
  for (const [key, value] of keychain) phone.keychain.set(key, value);
  jest.setSystemTime(Date.now() + 7200 * SECOND);
  cloud.fault = () => 'lost-request';
  open(phone);
  sync.startSync();
  // The sign-in library tries for half a minute by itself.
  await pass(40 * SECOND);
  cloud.fault = () => null;
  // It then repeats its last failure for a minute, without asking the server. With the random time
  // between attempts, the first real one comes after up to 166 seconds.
  for (let i = 0; i < 3; i += 1) await pass(100 * SECOND);
  expect(sync.getSyncStatus()).toMatchObject({ email: 'me@example.com', problem: null });
  expect(await app.all()).toHaveLength(1);
});

describe('deleting the account', () => {
  it('takes everything out of the cloud and off the phone, and signs out', async () => {
    await startSignedIn();
    await app.add('a');
    (require('@/outfits/today/count') as typeof import('@/outfits/today/count')).setOutfitCount(5);
    await sync.syncNow();
    await pass(10 * SECOND);
    expect(cloud.rows('garments')).toHaveLength(1);
    expect(cloud.objects.size).toBe(3);
    app.phone.settings.set(PROFILE_KEY, '{}');

    expect(await sync.deleteAccount()).toBe('ok');
    await pass();
    for (const table of ['garments', 'garment_photos', 'profiles']) expect(cloud.rows(table)).toEqual([]);
    expect(cloud.objects.size).toBe(0);
    expect(cloud.users.has('me@example.com')).toBe(false);
    expect(await app.rows('SELECT id FROM garments UNION ALL SELECT row_id FROM outbox UNION ALL SELECT key FROM sync_state')).toEqual([]);
    expect((require('@/outfits/today/count') as typeof import('@/outfits/today/count')).getOutfitCount()).toBe(4);
    expect(app.phone.settings.has(PROFILE_KEY)).toBe(false);
    expect(sync.getSyncStatus()).toMatchObject({ email: null, userId: null, knownEmail: null, problem: null });
  });

  it('changes nothing while offline', async () => {
    await startSignedIn();
    await app.add('a');
    await pass(10 * SECOND);
    setOnline(mockCurrent.phone, false);
    expect(await sync.deleteAccount()).toBe('offline');
    expect(cloud.users.has('me@example.com')).toBe(true);
    expect(await app.rows('SELECT id FROM garments')).toHaveLength(1);
    expect(sync.getSyncStatus().email).toBe('me@example.com');
  });
});
