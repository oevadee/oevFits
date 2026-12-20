import { act, render, screen, userEvent } from '@testing-library/react-native';

import { resetSync } from '@/sync/ui/testing';
import { ThemeProvider } from '@/theme';

import * as activityApi from '../../activity/api';
import type { ActivityItem } from '../../activity/api';
import { resetUnseen } from '../../activity/store';
import { resetFriends } from '../../friends/store';
import { ActivityScreen } from '../ActivityScreen';

const mockNavigate = jest.fn();
/** Runs the screen's focus effect again, as coming back to it does. */
const mockFocus = { effects: new Set<() => void>() };
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useRouter: () => ({ navigate: mockNavigate, push: mockNavigate }),
    useFocusEffect: (effect: () => void) => {
      useEffect(() => {
        effect();
        mockFocus.effects.add(effect);
        return () => {
          mockFocus.effects.delete(effect);
        };
      }, [effect]);
    },
  };
});
jest.mock('@/sync', () => ({
  ...jest.requireActual('@/sync/ui/testing').sync,
  postFiles: { sign: async (paths: string[]) => new Map(paths.map((path) => [path, `https://signed/${path}`])) },
}));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
  impactAsync: async () => {},
  selectionAsync: async () => {},
  notificationAsync: async () => {},
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => {} } }));

const maja = { userId: 'maja', username: 'maja.k', displayName: 'Maja', avatarPath: null };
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
  fetchMyAccount: async () => ({ username: 'adi', displayName: 'Adi', avatarPath: null }),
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

test('an answered request goes away even when the list cannot be loaded again', async () => {
  await render(<ActivityScreen />, { wrapper: ThemeProvider });
  const user = userEvent.setup();
  (activityApi.fetchActivity as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  await user.press(await screen.findByRole('button', { name: 'Accept Maja' }));
  expect(screen.queryByRole('button', { name: 'Accept Maja' })).toBeNull();
  expect(screen.queryByText('Friend requests')).toBeNull();
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.getByText('Maja and 4 others liked your fit')).toBeTruthy();
});

test('loads again when shown again', async () => {
  await render(<ActivityScreen />, { wrapper: ThemeProvider });
  expect(await screen.findByText('Maja commented: Love it')).toBeTruthy();
  cloud.items = cloud.items.filter(({ kind }) => kind !== 'comment');
  await act(async () => mockFocus.effects.forEach((effect) => effect()));
  expect(screen.queryByText('Maja commented: Love it')).toBeNull();
});
