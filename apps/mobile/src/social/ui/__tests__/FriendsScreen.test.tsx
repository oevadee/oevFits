import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { resetSync, sync } from '@/sync/ui/testing';
import { ThemeProvider } from '@/theme';

import type { Account, FriendEntry, SearchHit } from '../../friends/api';
import { resetProfile } from '../../account/profile';
import { resetFriends } from '../../friends/store';
import { FriendsScreen } from '../FriendsScreen';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));
jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
jest.mock('@/wardrobe/storage', () => ({ resolveUri: (path: string) => `file:///documents/${path}` }));
jest.mock('../../posts/api', () => ({ ...jest.requireActual('../../posts/api'), fetchFeed: async () => [] }));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
  impactAsync: async () => {},
  selectionAsync: async () => {},
  notificationAsync: async () => {},
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => {} } }));

// The cloud as the database functions would answer, for two people besides the owner.
const cloud = {
  account: null as Account | null,
  friends: [] as FriendEntry[],
  people: [
    { userId: 'maja', username: 'maja.k', displayName: 'Maja', avatarPath: null },
    { userId: 'mark', username: 'markus', displayName: '', avatarPath: null },
  ],
};
jest.mock('../../friends/api', () => {
  const actual = jest.requireActual('../../friends/api');
  const relation = (userId: string) => cloud.friends.find((entry) => entry.userId === userId)?.state ?? 'none';
  return {
    ...actual,
    fetchMyAccount: jest.fn(async () => cloud.account),
    fetchFriends: jest.fn(async () => cloud.friends),
    searchAccounts: jest.fn(async (query: string): Promise<SearchHit[]> =>
      cloud.people
        .filter((person) => person.username.startsWith(query) || person.displayName.toLowerCase().startsWith(query))
        .map((person) => ({ ...person, relation: relation(person.userId) }))),
    requestFriend: jest.fn(async (userId: string) => {
      const person = cloud.people.find((entry) => entry.userId === userId)!;
      cloud.friends.push({ ...person, state: 'sent', since: '2026-12-18' });
      return 'sent';
    }),
    answerRequest: jest.fn(async (userId: string, accept: boolean) => {
      const entry = cloud.friends.find((friend) => friend.userId === userId)!;
      if (accept) entry.state = 'friend';
      else cloud.friends = cloud.friends.filter((friend) => friend !== entry);
    }),
    removeFriend: jest.fn(async (userId: string) => {
      cloud.friends = cloud.friends.filter((friend) => friend.userId !== userId);
    }),
  };
});

beforeEach(() => {
  jest.useFakeTimers();
  resetSync({ email: 'me@example.com', checked: true });
  resetFriends();
  resetProfile();
  cloud.account = { username: 'adi' };
  cloud.friends = [];
});
afterEach(() => jest.useRealTimers());

async function open({ friends = true } = {}) {
  await render(<FriendsScreen />, { wrapper: ThemeProvider });
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  if (friends && cloud.account) await user.press(await screen.findByRole('radio', { name: /^Friends/ }));
  return user;
}

test('asks for a username first, and says when one is taken', async () => {
  cloud.account = null;
  sync.callCloud.mockImplementation((async (name: string, args: Record<string, string>) => {
    if (name === 'my_profile') return { username: null, displayName: 'Adi', avatarPath: null };
    if (name !== 'save_profile') return null;
    if (args.p_username === 'taken') return 'taken';
    cloud.account = { username: args.p_username! };
    return 'ok';
  }) as never);
  const user = await open({ friends: false });
  expect(await screen.findByText('Pick a username')).toBeTruthy();
  // Known from another oev app already, but not to be found by friends here yet.
  await waitFor(() => expect(screen.getByLabelText('Name').props.value).toBe('Adi'));
  await user.type(screen.getByLabelText('Username'), 'ab');
  await user.press(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText(/Use 3 to 20 letters/)).toBeTruthy();
  await user.clear(screen.getByLabelText('Username'));
  await user.type(screen.getByLabelText('Username'), 'Taken');
  await user.press(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('Somebody already has this username.')).toBeTruthy();
  await user.clear(screen.getByLabelText('Username'));
  await user.type(screen.getByLabelText('Username'), 'Adi_O');
  await user.press(screen.getByRole('button', { name: 'Save' }));
  // The feed comes first, empty until something is shared.
  expect(await screen.findByText('No fits yet')).toBeTruthy();
  await user.press(screen.getByRole('radio', { name: 'Friends' }));
  expect(await screen.findByText(/You are @adi_o/)).toBeTruthy();
});

test('suggests people from three letters on, and sends a request', async () => {
  const user = await open();
  const search = await screen.findByLabelText('Find friends by username');
  await user.type(search, 'ma');
  await act(async () => jest.advanceTimersByTime(500));
  expect(screen.queryByText('Maja')).toBeNull();
  await user.type(search, 'j');
  await act(async () => jest.advanceTimersByTime(500));
  expect(await screen.findByText('Maja')).toBeTruthy();
  expect(screen.queryByText('@markus')).toBeNull();
  await user.press(screen.getByRole('button', { name: 'Add Maja' }));
  await act(async () => jest.advanceTimersByTime(500));
  expect(await screen.findByText('Requested')).toBeTruthy();
  expect(screen.getByText('Waiting for an answer')).toBeTruthy();
});

test('accepts and declines requests, and removes a friend after asking', async () => {
  cloud.friends = [
    { ...cloud.people[0]!, state: 'received', since: '2026-12-18' },
    { ...cloud.people[1]!, state: 'received', since: '2026-12-18' },
  ];
  const user = await open();
  await user.press(await screen.findByRole('button', { name: 'Accept Maja' }));
  await user.press(await screen.findByRole('button', { name: 'Decline @markus' }));
  expect(screen.queryByText('Requests')).toBeNull();
  expect(cloud.friends.map(({ userId, state }) => `${userId}:${state}`)).toEqual(['maja:friend']);
  const alert = jest.spyOn(Alert, 'alert');
  await user.press(screen.getByRole('button', { name: 'Remove Maja' }));
  const buttons = alert.mock.calls[0]![2]!;
  await act(async () => buttons.find(({ text }) => text === 'Remove')!.onPress!());
  expect(await screen.findByText(/No friends yet/)).toBeTruthy();
});

test('asks to sign in without an account', async () => {
  resetSync({ email: null, checked: true });
  await open({ friends: false });
  expect(screen.getByText('Sign in to add friends')).toBeTruthy();
  await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(screen.getByRole('button', { name: 'Sign in' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/sign-in');
});

test('shows how many requests wait, on the Friends switch', async () => {
  cloud.friends = [{ ...cloud.people[0]!, state: 'received', since: '2026-12-18' }];
  await open({ friends: false });
  expect(await screen.findByRole('radio', { name: 'Friends (1)' })).toBeTruthy();
});
