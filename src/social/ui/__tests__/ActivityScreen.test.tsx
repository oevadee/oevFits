import { render, screen, userEvent } from '@testing-library/react-native';

import { resetSync } from '@/sync/ui/testing';
import { ThemeProvider } from '@/theme';

import type { ActivityItem } from '../../activity/api';
import { resetUnseen } from '../../activity/store';
import { resetFriends } from '../../friends/store';
import { ActivityScreen } from '../ActivityScreen';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate, push: mockNavigate }) }));
jest.mock('@/sync', () => ({
  ...jest.requireActual('@/sync/ui/testing').sync,
  postFiles: { sign: async (paths: string[]) => new Map(paths.map((path) => [path, `https://signed/${path}`])) },
}));
jest.mock('expo-haptics', () => ({ ImpactFeedbackStyle: {}, impactAsync: async () => {} }));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => {} } }));

const maja = { userId: 'maja', username: 'maja.k', displayName: 'Maja' };
const cloud = { items: [] as ActivityItem[], seen: 0 };
jest.mock('../../activity/api', () => ({
  fetchActivity: jest.fn(async () => cloud.items),
  fetchUnseen: jest.fn(async () => cloud.items.filter(({ kind }) => kind === 'request').length),
  markSeen: jest.fn(async () => {
    cloud.seen += 1;
  }),
}));
jest.mock('../../friends/api', () => ({
  ...jest.requireActual('../../friends/api'),
  fetchMyAccount: async () => ({ username: 'adi', displayName: 'Adi' }),
  fetchFriends: async () => [],
  answerRequest: jest.fn(async (userId: string) => {
    cloud.items = cloud.items.filter((item) => !(item.kind === 'request' && item.actor.userId === userId));
  }),
}));

const post = { id: 'post-1', date: '2026-12-17', thumbnail: 'me/a/0.webp' };

beforeEach(() => {
  resetSync({ email: 'me@example.com', checked: true });
  resetUnseen();
  resetFriends();
  cloud.seen = 0;
  cloud.items = [
    { kind: 'request', at: new Date().toISOString(), actor: maja, others: 0, post: null, body: null, commentId: null },
    { kind: 'hearts', at: new Date().toISOString(), actor: maja, others: 4, post, body: null, commentId: null },
    { kind: 'comment', at: new Date().toISOString(), actor: maja, others: 0, post, body: 'Love it', commentId: 'c1' },
  ];
});

test('shows requests on top, grouped hearts and comments, and marks them seen', async () => {
  await render(<ActivityScreen />, { wrapper: ThemeProvider });
  const user = userEvent.setup();
  expect(await screen.findByText('Friend requests')).toBeTruthy();
  expect(screen.getByText('Maja and 4 others liked your fit')).toBeTruthy();
  expect(screen.getByText('Maja commented: Love it')).toBeTruthy();
  expect(cloud.seen).toBe(1);
  await user.press(screen.getByRole('button', { name: /Maja and 4 others liked your fit/ }));
  expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/post/[id]', params: { id: 'post-1' } });
});

test('accepts a request right there', async () => {
  await render(<ActivityScreen />, { wrapper: ThemeProvider });
  const user = userEvent.setup();
  await user.press(await screen.findByRole('button', { name: 'Accept Maja' }));
  expect(await screen.findByText('Maja and 4 others liked your fit')).toBeTruthy();
  expect(screen.queryByText('Friend requests')).toBeNull();
});

test('says what shows up here when there is nothing', async () => {
  cloud.items = [];
  await render(<ActivityScreen />, { wrapper: ThemeProvider });
  expect(await screen.findByText('Nothing yet')).toBeTruthy();
});
