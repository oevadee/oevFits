import { renderHook } from '@testing-library/react-native';

import { resetSync } from '@/sync/ui/testing';

import * as api from '../api';
import { getFriendsState, refreshFriends, resetFriends, useFriends } from '../store';

jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
const mockStorage = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockStorage.get(key) ?? null,
    setItemSync: (key: string, value: string) => mockStorage.set(key, value),
  },
}));
jest.mock('../api', () => ({
  ...jest.requireActual('../api'),
  fetchMyAccount: jest.fn(async () => ({ username: 'adi', displayName: '' })),
  fetchFriends: jest.fn(async () => []),
}));

beforeEach(() => {
  jest.useFakeTimers({ now: Date.parse('2026-12-18T10:00:00Z') });
  resetSync({ email: 'me@example.com', checked: true });
  resetFriends();
  mockStorage.clear();
  jest.clearAllMocks();
});

afterEach(() => jest.useRealTimers());

test('showing friends again within a moment asks nothing, pulling to refresh always does', async () => {
  await (await renderHook(() => useFriends())).unmount();
  await renderHook(() => useFriends());
  expect(api.fetchFriends).toHaveBeenCalledTimes(1);
  await refreshFriends();
  expect(api.fetchFriends).toHaveBeenCalledTimes(2);
});

test('friends kept by an older version cannot break them', () => {
  mockStorage.set('social.friends', JSON.stringify({
    email: 'me@example.com',
    account: { username: 7 },
    friends: [
      { userId: 'maja', username: 'maja.k', displayName: null, state: 'friend', since: '2026-12-01' },
      { userId: 'mark', username: 'markus', state: 'blocked' },
      null,
    ],
  }));
  expect(getFriendsState()).toMatchObject({
    account: undefined,
    friends: [{ userId: 'maja', username: 'maja.k', displayName: '', state: 'friend', since: '2026-12-01' }],
  });
});
