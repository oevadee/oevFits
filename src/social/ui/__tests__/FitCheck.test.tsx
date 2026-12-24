import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Alert, Text } from 'react-native';

import { resetSync } from '@/sync/ui/testing';
import { ThemeProvider } from '@/theme';

import type { Comment, Post } from '../../posts/api';
import { resetFeed } from '../../posts/feed';
import { FeedView } from '../FeedView';
import { PostScreen } from '../PostScreen';

const mockNavigate = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ navigate: mockNavigate, back: mockBack }),
  useLocalSearchParams: () => ({ id: 'post-1' }),
}));
jest.mock('@/sync', () => ({
  ...jest.requireActual('@/sync/ui/testing').sync,
  postFiles: { sign: async (paths: string[]) => new Map(paths.map((path) => [path, `https://signed/${path}`])) },
}));
jest.mock('@/wardrobe/storage', () => ({ resolveUri: (path: string) => `file:///documents/${path}` }));
jest.mock('@/weather/date', () => ({ useCalendarDate: () => '2026-12-18' }));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
  impactAsync: async () => {},
  selectionAsync: async () => {},
  notificationAsync: async () => {},
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => {} } }));

const cloud = { posts: [] as Post[], comments: [] as Comment[], heartFails: false };
jest.mock('../../posts/api', () => {
  const actual = jest.requireActual('../../posts/api');
  return {
    ...actual,
    fetchFeed: jest.fn(async () => cloud.posts),
    fetchPost: jest.fn(async (id: string) => cloud.posts.find((post) => post.id === id) ?? null),
    fetchComments: jest.fn(async () => cloud.comments),
    setHeart: jest.fn(async (id: string, on: boolean) => {
      if (cloud.heartFails) throw new Error('offline');
      const post = cloud.posts.find((entry) => entry.id === id)!;
      post.hearted = on;
      post.hearts += on ? 1 : -1;
      return post.hearts;
    }),
    addComment: jest.fn(async (_id: string, body: string) => {
      cloud.comments.push({
        id: `c${cloud.comments.length}`, userId: 'me', username: 'adi', displayName: 'Adi', avatarPath: null, body, createdAt: '', canDelete: true,
      });
    }),
    deleteComment: jest.fn(async (id: string) => {
      cloud.comments = cloud.comments.filter((comment) => comment.id !== id);
    }),
  };
});

const post = (patch: Partial<Post> = {}): Post => ({
  id: 'post-1', userId: 'maja', username: 'maja.k', displayName: 'Maja', avatarPath: null, date: '2026-12-17',
  items: [
    { slot: 'base', category: 'tshirt', colors: [], pattern: 'solid', warmth: 2, path: 'maja/a/0.webp', width: 600, height: 700 },
    { slot: 'bottom', category: 'pants', colors: [], pattern: 'solid', warmth: 3, path: 'maja/a/1.webp', width: 500, height: 900 },
  ],
  weather: { feelsDay: 3, text: 'Feels like 3° \u00B7 Dry' },
  photoPath: null, createdAt: '2026-12-17T10:00:00Z', hearts: 0, hearted: false, comments: 0, mine: false,
  ...patch,
});

beforeEach(() => {
  resetSync({ email: 'me@example.com', checked: true });
  resetFeed();
  cloud.posts = [post()];
  cloud.comments = [];
  cloud.heartFails = false;
  jest.clearAllMocks();
});

test('the feed shows a friend\u2019s fit, hearts it and opens it', async () => {
  await render(<FeedView header={<Text>header</Text>} />, { wrapper: ThemeProvider });
  const user = userEvent.setup();
  expect(await screen.findByText('Maja')).toBeTruthy();
  expect(screen.getByText('Yesterday \u00B7 Feels like 3° \u00B7 Dry')).toBeTruthy();
  await user.press(screen.getByRole('button', { name: 'Heart this fit' }));
  expect(await screen.findByRole('button', { name: 'Remove your heart' })).toBeTruthy();
  expect(screen.getByText('1')).toBeTruthy();
  await user.press(screen.getByRole('button', { name: 'Comment' }));
  expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/post/[id]', params: { id: 'post-1' } });
});

test('a heart goes back when the cloud does not take it', async () => {
  cloud.heartFails = true;
  await render(<FeedView header={<Text>header</Text>} />, { wrapper: ThemeProvider });
  const user = userEvent.setup();
  await user.press(await screen.findByRole('button', { name: 'Heart this fit' }));
  expect(await screen.findByRole('button', { name: 'Heart this fit' })).toBeTruthy();
  expect(screen.getByRole('alert')).toBeTruthy();
});

test('says what to do when there is nothing yet', async () => {
  cloud.posts = [];
  await render(<FeedView header={<Text>header</Text>} />, { wrapper: ThemeProvider });
  expect(await screen.findByText('No fits yet')).toBeTruthy();
  await userEvent.setup().press(screen.getByRole('button', { name: 'Go to Today' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/');
});

test('comments on a fit, and deletes your own comment', async () => {
  await render(<PostScreen />, { wrapper: ThemeProvider });
  const user = userEvent.setup();
  expect(await screen.findByText('No comments yet.')).toBeTruthy();
  await user.type(screen.getByLabelText('Add a comment'), 'Love the jeans');
  await user.press(screen.getByRole('button', { name: 'Send' }));
  expect(await screen.findByText(/Love the jeans/)).toBeTruthy();
  const alert = jest.spyOn(Alert, 'alert');
  await user.longPress(screen.getByText(/Love the jeans/));
  const buttons = alert.mock.calls[0]![2]!;
  await act(async () => buttons.find(({ text }) => text === 'Delete')!.onPress!());
  expect(await screen.findByText('No comments yet.')).toBeTruthy();
});

test('says when a fit is gone', async () => {
  cloud.posts = [];
  await render(<PostScreen />, { wrapper: ThemeProvider });
  expect(await screen.findByText('This fit is gone')).toBeTruthy();
});
