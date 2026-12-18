import { renderHook } from '@testing-library/react-native';

import { resetSync } from '@/sync/ui/testing';

import * as api from '../api';
import { FRESH_FOR } from '../../fresh';
import { getFeed, loadMore, refreshFeed, resetFeed, useFeed } from '../feed';

jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
const mockStorage = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockStorage.get(key) ?? null,
    setItemSync: (key: string, value: string) => mockStorage.set(key, value),
  },
}));
jest.mock('../api', () => ({ ...jest.requireActual('../api'), fetchFeed: jest.fn(async () => []) }));

const fetchFeed = api.fetchFeed as jest.Mock;

beforeEach(() => {
  jest.useFakeTimers({ now: Date.parse('2026-12-18T10:00:00Z') });
  resetSync({ email: 'me@example.com', checked: true });
  resetFeed();
  mockStorage.clear();
  jest.clearAllMocks();
});

afterEach(() => jest.useRealTimers());

test('showing the feed again within a moment asks nothing, pulling to refresh always does', async () => {
  const first = await renderHook(() => useFeed());
  await first.unmount();
  expect(fetchFeed).toHaveBeenCalledTimes(1);
  // Feed, Friends, Feed again.
  await renderHook(() => useFeed());
  expect(fetchFeed).toHaveBeenCalledTimes(1);
  await refreshFeed();
  expect(fetchFeed).toHaveBeenCalledTimes(2);
  jest.advanceTimersByTime(FRESH_FOR + 1);
  await renderHook(() => useFeed());
  expect(fetchFeed).toHaveBeenCalledTimes(3);
});

test('a page that does not load leaves what is shown, with its own problem', async () => {
  const page = Array.from({ length: api.PAGE }, (_, index) => api.storedPost({ id: `p${index}`, createdAt: '2026-12-17T10:00:00Z' }));
  fetchFeed.mockResolvedValueOnce(page);
  await refreshFeed();
  fetchFeed.mockRejectedValueOnce(new Error('offline'));
  await loadMore();
  expect(getFeed()).toMatchObject({ problem: null, moreProblem: 'unavailable' });
  expect(getFeed().posts).toHaveLength(api.PAGE);
});

test('a feed kept by an older version cannot break it', async () => {
  mockStorage.set('social.feed', JSON.stringify({
    email: 'me@example.com',
    posts: [{ id: 'a', items: 'nope', hearts: 'many', weather: 3 }, null, 'post', { username: 'no id' }],
  }));
  expect(getFeed().posts).toEqual([
    expect.objectContaining({ id: 'a', items: [], hearts: 0, weather: null, displayName: '' }),
  ]);
});
