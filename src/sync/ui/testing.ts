import { useSyncExternalStore } from 'react';

import type { ResetResult, SignInResult, SignUpResult, SyncStatus } from '../types';

// An in-memory stand-in for '@/sync'. The test says what the cloud is doing.
const SIGNED_OUT: SyncStatus = {
  configured: true, checked: false, email: null, userId: null, knownEmail: null, running: false, waiting: 0, downloading: 0, lastSyncedAt: null, problem: null,
};
// Until `resetSync`, as in a build without cloud settings.
let status: SyncStatus = { ...SIGNED_OUT, configured: false };
const listeners = new Set<() => void>();

export const OWNER = { email: 'me@example.com', password: 'correct horse' };

export function setSync(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  // The id comes and goes with the email.
  if ('email' in patch) status.userId = patch.email ? (patch.userId ?? 'me') : null;
  listeners.forEach((listener) => listener());
}

class CloudCallError extends Error {
  constructor(readonly problem: 'signed-out' | 'offline' | 'unavailable') {
    super(`Cloud call: ${problem}`);
  }
}

export const sync = {
  CloudCallError,
  /** Tests that need answers mock the module that calls this. */
  callCloud: jest.fn(async (): Promise<never> => {
    throw new CloudCallError('unavailable');
  }),
  startSync: jest.fn(),
  syncNow: jest.fn(async () => setSync({ running: true })),
  signIn: jest.fn(async (email: string, password: string): Promise<SignInResult> => {
    if (email !== OWNER.email || password !== OWNER.password) return 'wrong-password';
    // As the real one, it starts a run by itself.
    setSync({ email, problem: null, running: true });
    return 'ok';
  }),
  /** The owner's email exists already; every other one waits for its confirmation email. */
  signUp: jest.fn(async (email: string): Promise<SignUpResult> => (email === OWNER.email ? 'exists' : 'confirm')),
  resetPassword: jest.fn(async (_email: string): Promise<ResetResult> => 'sent'),
  signOut: jest.fn(async () => setSync({ ...SIGNED_OUT, checked: status.checked })),
  /** Only oevFits, until a test says otherwise. */
  otherApps: jest.fn(async (): Promise<string[] | null> => []),
  deleteAccount: jest.fn(async (_everywhere: boolean): Promise<'ok' | 'offline' | 'unavailable'> => {
    setSync({ ...SIGNED_OUT, checked: status.checked });
    return 'ok';
  }),
  avatarUrl: (path: string) => `https://cloud.example/${path}`,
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
