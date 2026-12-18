import type { SyncProblem, SyncStatus } from '../types';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Where things stand, or null when only the problem is worth saying. */
export function describeStatus(status: SyncStatus): string | null {
  const { running, waiting, downloading, lastSyncedAt, problem } = status;
  if (running) {
    if (downloading > 0) return `Getting ${count(downloading, 'photo')}`;
    return waiting > 0 ? 'Saving…' : 'Checking for changes…';
  }
  if (waiting > 0) return `${count(waiting, 'change')} waiting`;
  if (downloading > 0) return `${count(downloading, 'photo')} still to come`;
  if (problem !== null && problem !== 'offline') return null;
  return lastSyncedAt === null ? 'Not saved in the cloud yet' : 'Everything is saved in the cloud';
}

/** What is wrong and what to do about it. */
export const PROBLEMS: Record<SyncProblem, string> = {
  offline: 'No connection. Your clothes are safe on this phone, and saving goes on once you are online.',
  'signed-out': 'You were signed out. Sign in again to keep saving to the cloud.',
  unavailable:
    'The cloud does not answer. Your project may be paused after a week without use. You can resume it at supabase.com.',
  refused:
    'The cloud did not accept some changes. They are still on this phone. Tap Sync now to try again. If that does not help, export a backup.',
  full: 'There is no room left for photos. Free up space on this iPhone or in your project at supabase.com, then tap Sync now.',
};

/** "5 minutes ago". A clock that was set back counts as now. */
export function timeAgo(then: number, now: number): string {
  const passed = now - then;
  if (passed < MINUTE) return 'just now';
  if (passed < HOUR) return `${count(Math.floor(passed / MINUTE), 'minute')} ago`;
  if (passed < DAY) return `${count(Math.floor(passed / HOUR), 'hour')} ago`;
  return `${count(Math.floor(passed / DAY), 'day')} ago`;
}

/**
 * The app asks to sign in before anything else: in a build with cloud settings, once the phone knows
 * that nobody is signed in. A build without them works as before, without an account.
 */
export const mustSignIn = (status: SyncStatus) => status.configured && status.checked && needsSignIn(status);

/** Signed out, on purpose or because the sign-in ended. */
export const needsSignIn = ({ email, problem }: SyncStatus) => email === null || problem === 'signed-out';

/**
 * True when syncing cannot go on without the owner. Being offline never counts, and a cloud that
 * does not answer only after a day, because it often comes back by itself.
 */
export function needsOwner({ configured, problem, lastSyncedAt }: SyncStatus, now: number): boolean {
  if (!configured || problem === null || problem === 'offline') return false;
  return problem !== 'unavailable' || lastSyncedAt === null || now - lastSyncedAt > DAY;
}
