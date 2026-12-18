import { act, renderHook } from '@testing-library/react-native';

import { resetSync } from '@/sync/ui/testing';

import * as api from '../api';
import type { Post } from '../api';
import { getFeed, refreshFeed, resetFeed, toggleHeart } from '../feed';
import { usePost } from '../usePost';

jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => {} } }));
jest.mock('../api', () => ({
  ...jest.requireActual('../api'),
  fetchFeed: jest.fn(async () => []),
  fetchPost: jest.fn(),
  setHeart: jest.fn(),
}));

const fetchPost = api.fetchPost as jest.Mock;
const post = (id: string, patch: Partial<Post> = {}): Post => ({
  id, userId: 'maja', username: 'maja.k', displayName: 'Maja', avatarPath: null, date: '2026-12-17', items: [], weather: null,
  photoPath: null, createdAt: '2026-12-17T10:00:00Z', hearts: 0, hearted: false, comments: 0, mine: false, ...patch,
});

/** A promise and the means to settle it later. */
function later<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  resetSync({ email: 'me@example.com', checked: true });
  resetFeed();
  jest.clearAllMocks();
});

test('only the answer for the post shown now counts', async () => {
  const first = later<Post | null>();
  const second = later<Post | null>();
  fetchPost.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const { result, rerender } = await renderHook(({ id }: { id: string }) => usePost(id), { initialProps: { id: 'a' } });
  await rerender({ id: 'b' });
  await act(async () => second.resolve(post('b')));
  await act(async () => first.resolve(post('a')));
  expect(result.current.post?.id).toBe('b');
});

test('says why it failed, and tries again', async () => {
  fetchPost.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(post('a'));
  const { result } = await renderHook(() => usePost('a'));
  await act(async () => {});
  expect(result.current).toMatchObject({ post: undefined, problem: 'unavailable' });
  await act(async () => result.current.retry());
  expect(result.current).toMatchObject({ post: { id: 'a' }, problem: null });
});

test('starts from the feed, and a post the cloud no longer shows leaves the feed', async () => {
  (api.fetchFeed as jest.Mock).mockResolvedValueOnce([post('a', { hearts: 3 })]);
  await refreshFeed();
  const pending = later<Post | null>();
  fetchPost.mockReturnValueOnce(pending.promise);
  const { result } = await renderHook(() => usePost('a'));
  expect(result.current.post?.hearts).toBe(3);
  await act(async () => pending.resolve(null));
  expect(result.current.post).toBeNull();
  expect(getFeed().posts).toEqual([]);
});

test('a heart that fails takes back only itself', async () => {
  (api.fetchFeed as jest.Mock).mockResolvedValueOnce([post('a', { hearts: 3 })]);
  await refreshFeed();
  fetchPost.mockResolvedValueOnce(post('a', { hearts: 3 }));
  const { result } = await renderHook(() => usePost('a'));
  await act(async () => {});
  const refused = later<number>();
  (api.setHeart as jest.Mock).mockReturnValueOnce(refused.promise);
  let done!: Promise<unknown>;
  await act(async () => {
    done = toggleHeart(result.current.post!, result.current.update);
  });
  // A comment lands meanwhile.
  await act(async () => result.current.update({ comments: 1 }));
  await act(async () => {
    refused.reject(new Error('offline'));
    await done;
  });
  expect(result.current.post).toMatchObject({ hearted: false, hearts: 3, comments: 1 });
  expect(getFeed().posts[0]).toMatchObject({ hearted: false, hearts: 3, comments: 1 });
});
