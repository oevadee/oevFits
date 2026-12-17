import type { SignInResult, SyncStatus } from './types';

export type { SignInResult, SyncProblem, SyncStatus } from './types';

const IDLE: SyncStatus = {
  configured: false, email: null, running: false, waiting: 0, downloading: 0, lastSyncedAt: null, problem: null,
};

/** Call once at app start. Never throws. Does nothing in a build without cloud settings. */
export function startSync(): void {}

/** Sends and fetches everything now. Never rejects; the status tells what went wrong. */
export async function syncNow(): Promise<void> {}

export async function signIn(_email: string, _password: string): Promise<SignInResult> {
  return 'unavailable';
}

/** Keeps all data on the phone. */
export async function signOut(): Promise<void> {}

export function getSyncStatus(): SyncStatus {
  return IDLE;
}

export function useSyncStatus(): SyncStatus {
  return IDLE;
}
