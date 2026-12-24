import type { SyncStatus } from '../../types';
import { describeStatus, needsOwner, timeAgo } from '../words';

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;
const synced: SyncStatus = {
  configured: true, checked: true, email: 'me@example.com', userId: 'me', knownEmail: 'me@example.com', running: false, waiting: 0, downloading: 0, lastSyncedAt: NOW, problem: null,
};

test.each<[Partial<SyncStatus>, string | null]>([
  [{}, 'Everything is saved in the cloud'],
  [{ problem: 'offline' }, 'Everything is saved in the cloud'],
  [{ lastSyncedAt: null }, 'Not saved in the cloud yet'],
  [{ waiting: 1 }, '1 change waiting'],
  [{ waiting: 12, problem: 'offline' }, '12 changes waiting'],
  [{ running: true, waiting: 12 }, 'Saving…'],
  [{ running: true }, 'Checking for changes…'],
  [{ running: true, downloading: 8 }, 'Getting 8 photos'],
  [{ downloading: 1 }, '1 photo still to come'],
  // Never claims that all is well next to a problem.
  [{ problem: 'unavailable' }, null],
  [{ problem: 'refused' }, null],
])('%j reads as %s', (patch, words) => {
  expect(describeStatus({ ...synced, ...patch })).toBe(words);
});

test.each([
  [-5, 'just now'], [59_000, 'just now'], [60_000, '1 minute ago'], [59 * 60_000, '59 minutes ago'],
  [HOUR, '1 hour ago'], [23 * HOUR, '23 hours ago'], [49 * HOUR, '2 days ago'],
])('%d ms ago is %s', (passed, words) => {
  expect(timeAgo(NOW - passed, NOW)).toBe(words);
});

test.each<[Partial<SyncStatus>, boolean]>([
  [{}, false],
  [{ problem: 'offline', lastSyncedAt: NOW - 90 * HOUR }, false],
  [{ problem: 'signed-out' }, true],
  [{ problem: 'refused' }, true],
  [{ problem: 'full' }, true],
  [{ problem: 'unavailable', lastSyncedAt: NOW - 23 * HOUR }, false],
  [{ problem: 'unavailable', lastSyncedAt: NOW - 25 * HOUR }, true],
  [{ problem: 'refused', configured: false }, false],
  [{ email: null }, false],
])('%j needs the owner: %s', (patch, needed) => {
  expect(needsOwner({ ...synced, ...patch }, NOW)).toBe(needed);
});

test('asks to sign in first only with cloud settings, once the phone knows nobody is signed in', () => {
  const { mustSignIn } = jest.requireActual('../words') as typeof import('../words');
  expect(mustSignIn(synced)).toBe(false);
  expect(mustSignIn({ ...synced, email: null })).toBe(true);
  expect(mustSignIn({ ...synced, problem: 'signed-out' })).toBe(true);
  expect(mustSignIn({ ...synced, email: null, checked: false })).toBe(false);
  expect(mustSignIn({ ...synced, email: null, configured: false })).toBe(false);
});
