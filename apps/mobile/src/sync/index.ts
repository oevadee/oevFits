import type { Db } from '@oevfits/core/db/sql';
import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';
import { useSyncExternalStore } from 'react';
import type { File } from 'expo-file-system';
import { AppState } from 'react-native';

import { getDb } from '@/db/db';
import { notifyOutfits, subscribeOutfits } from '@/outfits/storage/store';
import { isProfileDirty, subscribeProfile } from '@/profile/changes';
import { notifyRatings, subscribeRatings } from '@/ratings/storage/store';
import { notifyGarments, subscribe as subscribeGarments } from '@/wardrobe/storage/store';

import { AVATARS, CloudError, createCloud, type Cloud } from './cloud';
import { runSync, type Run } from './run';
import { erasePhone } from './erase';
import { adoptAccount, countWork, getAccount, getState, setAccount, setState } from './state';
import type { CloudCallProblem, DeleteResult, ResetResult, SignInResult, SignUpResult, SyncProblem, SyncStatus } from './types';

export type { CloudCallProblem, DeleteResult, ResetResult, SignInResult, SignUpResult, SyncProblem, SyncStatus } from './types';

const SECOND = 1000;
const AFTER_CHANGE = 4 * SECOND;
const FIRST_RETRY = 5 * SECOND;
const LAST_RETRY = 15 * 60 * SECOND;

let status: SyncStatus = {
  configured: false, checked: false, email: null, userId: null, knownEmail: null, running: false, waiting: 0, downloading: 0, lastSyncedAt: null, problem: null,
};
const listeners = new Set<() => void>();

/** Always a new object, so that screens look again for photos that have arrived. */
function setStatus(patch: Partial<SyncStatus>): void {
  status = { ...status, ...patch };
  for (const listener of [...listeners]) listener();
}

export const getSyncStatus = (): SyncStatus => status;

function subscribeStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useSyncStatus = (): SyncStatus => useSyncExternalStore(subscribeStatus, getSyncStatus);

let cloud: Cloud | null = null;
let isForeground = true;
/** Set by a change during a run, which then is followed by another. */
let isDirty = false;
/** Sign-ins, sign-outs and deletions under way. They may overlap, and sync waits for all of them. */
let pauses = 0;
const isPaused = () => pauses > 0;
/** True while sync itself tells the app about changes. */
let isNotifying = false;
/** Runs in a row that did not get through. */
let failures = 0;
let running: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

async function isOffline(): Promise<boolean> {
  try {
    return (await getNetworkStateAsync()).isConnected === false;
  } catch {
    return false;
  }
}

/** Reads the status from the database. */
async function refresh(db: Db): Promise<{ refused: number }> {
  const { waiting, refused, downloading } = await countWork(db);
  const account = await getAccount(db);
  const lastSyncedAt = await getState(db, 'last_synced_at');
  const isSignedIn = account?.signedIn && status.problem !== 'signed-out';
  setStatus({
    waiting,
    downloading,
    lastSyncedAt: lastSyncedAt === null ? null : Number(lastSyncedAt),
    knownEmail: account?.email ?? null,
    checked: true,
    email: isSignedIn ? account.email : null,
    userId: isSignedIn ? account.id : null,
  });
  return { refused };
}

function notifyApp(changed: Run['changed']): void {
  const kinds = [...changed];
  changed.clear();
  isNotifying = true;
  try {
    if (kinds.some((kind) => kind === 'garments' || kind === 'garment_photos')) notifyGarments();
    if (kinds.some((kind) => kind === 'outfits' || kind === 'wears')) notifyOutfits();
    if (kinds.includes('ratings')) notifyRatings();
  } finally {
    isNotifying = false;
  }
}

async function toProblem(error: unknown): Promise<SyncProblem | null> {
  if (!(error instanceof CloudError)) {
    console.warn('Sync stopped', error);
    return /disk is full|no space/i.test(String(error)) ? 'full' : 'unavailable';
  }
  switch (error.failure) {
    case 'stopped':
      return null;
    case 'network':
      // One lost request is nothing special on the move. A host that never answers is a paused project.
      return failures < 2 || (await isOffline()) ? 'offline' : 'unavailable';
    case 'auth':
      return 'unavailable';
    default:
      return error.failure;
  }
}

/** One run. Never rejects. */
async function runOnce(activeCloud: Cloud): Promise<void> {
  isDirty = false;
  let problem: SyncProblem | null = null;
  try {
    const db = await getDb();
    const account = await getAccount(db);
    if (account ? !account.signedIn : !(await hasSession(activeCloud))) return;
    if (await isOffline()) {
      setStatus({ problem: 'offline' });
      return;
    }
    setStatus({ running: true });
    const user = await activeCloud.getUser();
    if (!(await adoptAccount(db, activeCloud, user))) {
      await activeCloud.signOut();
      throw new CloudError('signed-out', 'another account');
    }
    let notifiedAt = 0;
    const run: Run = {
      db, cloud: activeCloud, user,
      isFull: false,
      changed: new Set(),
      checkpoint() {
        if (!isForeground || isPaused()) throw new CloudError('stopped');
      },
      notify: () => notifyApp(run.changed),
      async report() {
        if (run.changed.size > 0 && Math.abs(Date.now() - notifiedAt) > SECOND) {
          notifiedAt = Date.now();
          run.notify();
        }
        await refresh(db);
      },
    };
    await runSync(run);
    failures = 0;
    const { refused } = await refresh(db);
    problem = run.isFull ? 'full' : refused > 0 ? 'refused' : null;
    setStatus({ running: false, problem });
  } catch (error) {
    const isStopped = error instanceof CloudError && error.failure === 'stopped';
    if (!isStopped) failures += 1;
    problem = await toProblem(error);
    setStatus({ running: false, ...(isStopped ? {} : { problem }) });
    // The counts may have changed on the way.
    await getDb().then(refresh).catch(() => {});
    if (!isStopped && problem !== 'signed-out') {
      const wait = Math.min(FIRST_RETRY * 2 ** (failures - 1), LAST_RETRY);
      schedule(wait * (0.5 + Math.random() / 2));
    }
  }
}

/** After the app was installed again, the keychain may still know the account. */
async function hasSession(activeCloud: Cloud): Promise<boolean> {
  try {
    await activeCloud.getUser();
    return true;
  } catch (error) {
    // Without an answer there may well be one, so the run goes on, fails, and is tried again.
    return !(error instanceof CloudError && error.failure === 'signed-out');
  }
}

function runNow(): Promise<void> {
  const activeCloud = cloud;
  if (!activeCloud || isPaused()) return Promise.resolve();
  clearTimeout(timer);
  timer = undefined;
  running ??= (async () => {
    do {
      await runOnce(activeCloud);
      // After a failure, the next attempt has its own time.
    } while (isDirty && failures === 0 && isForeground && !isPaused());
    if (failures === 0) await scheduleRefused();
  })()
    .catch((error: unknown) => console.warn('Sync stopped', error))
    .finally(() => {
      running = null;
    });
  return running;
}

/** Replaces an earlier plan. There are no timers in the background: coming back starts a run anyway. */
function schedule(wait: number): void {
  clearTimeout(timer);
  timer = undefined;
  if (!isForeground || !cloud) return;
  timer = setTimeout(() => void runNow(), wait);
}

/** What the cloud refused is tried again when its time comes. */
async function scheduleRefused(): Promise<void> {
  const next = await (await getDb()).getFirstAsync<{ at: number | null }>('SELECT MIN(next_at) AS at FROM outbox WHERE attempts > 0', []);
  if (next?.at && timer === undefined) schedule(Math.min(Math.max(next.at - Date.now(), FIRST_RETRY), 24 * 60 * 60 * SECOND));
}

async function onLocalChange(): Promise<void> {
  if (isNotifying) return;
  try {
    await refresh(await getDb());
  } catch {
    return;
  }
  if (running) isDirty = true;
  // While nothing gets through, the next attempt is planned already.
  else if (status.email !== null && (status.waiting > 0 || isProfileDirty()) && failures === 0) schedule(AFTER_CHANGE);
}

async function begin(): Promise<void> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || cloud) return;
  cloud = createCloud(url, key);
  setStatus({ configured: true });

  isForeground = AppState.currentState !== 'background';
  AppState.addEventListener('change', (state) => {
    const wasForeground = isForeground;
    isForeground = state !== 'background';
    if (!isForeground) clearTimeout(timer);
    else if (!wasForeground) void runAgain();
  });
  let wasOffline = false;
  addNetworkStateListener(({ isConnected }) => {
    if ((wasOffline || status.problem === 'offline') && isConnected && isForeground) void runAgain();
    wasOffline = isConnected === false;
  });
  for (const subscribe of [subscribeGarments, subscribeOutfits, subscribeRatings, subscribeProfile]) {
    subscribe(() => void onLocalChange());
  }
  await refresh(await getDb());
  await runNow();
}

/** Starts over, without waiting for the next attempt. A run that is just stopping is followed by another. */
async function runAgain(): Promise<void> {
  failures = 0;
  if (running) await running;
  await runNow();
}

/** Call once at app start. Never throws. Does nothing in a build without cloud settings. */
export function startSync(): void {
  begin().catch((error: unknown) => console.warn('Sync could not start', error));
}

/** Sends and fetches everything now, also what was refused before. Never rejects; the status tells what went wrong. */
export async function syncNow(): Promise<void> {
  if (!cloud || status.email === null) return;
  try {
    await (await getDb()).runAsync('UPDATE outbox SET next_at = 0', []);
    failures = 0;
    if (running) isDirty = true;
    await runNow();
  } catch (error) {
    console.warn('Could not sync', error);
  }
}

/** Waits until the current run has stopped, and keeps others from starting. */
async function paused<T>(task: () => Promise<T>): Promise<T> {
  pauses += 1;
  clearTimeout(timer);
  try {
    await running;
    return await task();
  } finally {
    pauses -= 1;
  }
}

export async function signIn(email: string, password: string): Promise<SignInResult> {
  const activeCloud = cloud;
  if (!activeCloud) return 'unavailable';
  const result = await paused(async (): Promise<SignInResult> => {
    if (await isOffline()) return 'offline';
    try {
      const user = await activeCloud.signIn(email.trim(), password);
      if (user === 'wrong-password') return user;
      const db = await getDb();
      try {
        if (!(await adoptAccount(db, activeCloud, user))) {
          await activeCloud.signOut();
          return 'other-account';
        }
      } catch (error) {
        // Whose phone this is could not be settled, so nobody is signed in.
        await activeCloud.signOut();
        throw error;
      }
      setStatus({ problem: null });
      await refresh(db);
      return 'ok';
    } catch (error) {
      if (!(error instanceof CloudError)) console.warn('Could not sign in', error);
      return (await isOffline()) ? 'offline' : 'unavailable';
    }
  });
  if (result === 'ok') void runAgain();
  return result;
}

/** Creates an account, and signs in when the project needs no confirmation by email. */
export async function signUp(email: string, password: string): Promise<SignUpResult> {
  const activeCloud = cloud;
  if (!activeCloud) return 'unavailable';
  if (await isOffline()) return 'offline';
  let created;
  try {
    created = await activeCloud.signUp(email.trim(), password);
  } catch (error) {
    if (!(error instanceof CloudError)) console.warn('Could not sign up', error);
    return (await isOffline()) ? 'offline' : 'unavailable';
  }
  if (typeof created === 'string') return created;
  // Signing in again settles whose phone this is, as for any other sign-in.
  const result = await signIn(email, password);
  return result === 'wrong-password' ? 'unavailable' : result;
}

/** Emails a link for choosing a new password. That happens on the web; the phone then signs in with it. */
export async function resetPassword(email: string): Promise<ResetResult> {
  const activeCloud = cloud;
  if (!activeCloud) return 'unavailable';
  if (await isOffline()) return 'offline';
  try {
    return await activeCloud.resetPassword(email.trim());
  } catch (error) {
    if (!(error instanceof CloudError)) console.warn('Could not ask for a new password', error);
    return (await isOffline()) ? 'offline' : 'unavailable';
  }
}

/** A failed call to the cloud for friends and posts. */
export class CloudCallError extends Error {
  constructor(readonly problem: CloudCallProblem) {
    super(`Cloud call: ${problem}`);
    this.name = 'CloudCallError';
  }
}

/**
 * Calls a database function as the signed-in owner. Throws a CloudCallError when that cannot be done,
 * so that a screen can say why.
 */
export function callCloud<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  return withCloud(name, (activeCloud) => activeCloud.rpc<T>(name, args));
}

/** Runs a task with the cloud as the signed-in owner, and turns its failures into CloudCallErrors. */
async function withCloud<T>(label: string, task: (activeCloud: Cloud, userId: string) => Promise<T>): Promise<T> {
  const activeCloud = cloud;
  if (!activeCloud || status.email === null) throw new CloudCallError('signed-out');
  if (await isOffline()) throw new CloudCallError('offline');
  try {
    const { id } = await activeCloud.getUser();
    return await task(activeCloud, id);
  } catch (error) {
    if (!(error instanceof CloudError)) {
      console.warn('Cloud call failed', label, error);
      throw new CloudCallError('unavailable');
    }
    if (error.failure === 'signed-out') throw new CloudCallError('signed-out');
    if (error.failure === 'network') throw new CloudCallError((await isOffline()) ? 'offline' : 'unavailable');
    throw new CloudCallError('unavailable');
  }
}

/** The files of shared posts. Paths start with the owner's id, which `ownPath` puts first. */
export const postFiles = {
  /** Uploads to <own id>/<path>, and resolves to that full path. */
  upload: (path: string, file: File): Promise<string> =>
    withCloud('upload', async (activeCloud, userId) => {
      await activeCloud.uploadPostFile(userId, path, file);
      return `${userId}/${path}`;
    }),
  remove: (paths: string[]): Promise<void> => withCloud('remove', (activeCloud) => activeCloud.removePostFiles(paths)),
  sign: (paths: string[]): Promise<Map<string, string>> => withCloud('sign', (activeCloud) => activeCloud.signPostFiles(paths)),
};

/** Profile pictures. Paths start with the owner's id. */
export const avatarFiles = {
  /** Uploads to <own id>/<path>, and resolves to that full path. */
  upload: (path: string, file: File): Promise<string> =>
    withCloud('upload avatar', async (activeCloud, userId) => {
      await activeCloud.uploadAvatar(userId, path, file);
      return `${userId}/${path}`;
    }),
  remove: (paths: string[]): Promise<void> => withCloud('remove avatar', (activeCloud) => activeCloud.removeAvatars(paths)),
};

/** Where anybody can load a profile picture from. Null without cloud settings. */
export function avatarUrl(path: string): string | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!url) return null;
  return `${url.replace(/\/+$/, '')}/storage/v1/object/public/${AVATARS}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

/** The other apps that this login is for. Null when the cloud did not say. */
export async function otherApps(): Promise<string[] | null> {
  try {
    return cloud ? await cloud.otherApps() : null;
  } catch {
    return null;
  }
}

/**
 * Deletes what oevFits has in the cloud, then everything of it on this phone, and signs out. Nothing on the
 * phone changes when the cloud could not be reached. `everywhere` empties the other apps of this login too.
 */
export async function deleteAccount(everywhere = false): Promise<DeleteResult> {
  const activeCloud = cloud;
  if (!activeCloud) return 'unavailable';
  return paused(async (): Promise<DeleteResult> => {
    if (await isOffline()) return 'offline';
    try {
      await activeCloud.deleteAccount(everywhere);
    } catch (error) {
      if (!(error instanceof CloudError)) console.warn('Could not delete the account', error);
      return (await isOffline()) ? 'offline' : 'unavailable';
    }
    const db = await getDb();
    await erasePhone(db);
    await setState(db, 'account', null);
    await activeCloud.signOut();
    failures = 0;
    setStatus({ problem: null, email: null, userId: null, knownEmail: null, lastSyncedAt: null });
    await refresh(db);
    isNotifying = true;
    try {
      notifyGarments();
      notifyOutfits();
      notifyRatings();
    } finally {
      isNotifying = false;
    }
    return 'ok';
  });
}

/** Keeps all data on the phone. */
export async function signOut(): Promise<void> {
  const activeCloud = cloud;
  if (!activeCloud) return;
  await paused(async () => {
    const db = await getDb();
    const account = await getAccount(db);
    if (account) await setAccount(db, { ...account, signedIn: false });
    await activeCloud.signOut();
    failures = 0;
    setStatus({ problem: null });
    await refresh(db);
  });
}
