import { useSyncExternalStore } from 'react';

import type { SignInResult, SyncStatus } from '../types';

// An in-memory stand-in for '@/sync'. The test says what the cloud is doing.
const SIGNED_OUT: SyncStatus = {
  configured: true, email: null, running: false, waiting: 0, downloading: 0, lastSyncedAt: null, problem: null,
};
let status = SIGNED_OUT;
const listeners = new Set<() => void>();

export const OWNER = { email: 'me@example.com', password: 'correct horse' };

export function setSync(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  listeners.forEach((listener) => listener());
}

export const sync = {
  startSync: jest.fn(),
  syncNow: jest.fn(async () => setSync({ running: true })),
  signIn: jest.fn(async (email: string, password: string): Promise<SignInResult> => {
    if (email !== OWNER.email || password !== OWNER.password) return 'wrong-password';
    setSync({ email, problem: null });
    return 'ok';
  }),
  signOut: jest.fn(async () => setSync({ ...SIGNED_OUT })),
  getSyncStatus: () => status,
  useSyncStatus: () =>
    useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
      () => status,
    ),
};

export function resetSync(patch: Partial<SyncStatus> = {}) {
  jest.clearAllMocks();
  setSync({ ...SIGNED_OUT, ...patch });
}
