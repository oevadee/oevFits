import { act, renderHook } from '@testing-library/react-native';

import { PROFILE_KEY } from '@/db/kv';
import { legacyName } from '@/profile/name';
import { OWNER, resetSync, setSync, sync } from '@/sync/ui/testing';

import { avatarChanged, refreshProfile, resetProfile, saveProfile, usePerson } from './profile';

const mockStorage = new Map<string, string>();
jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockStorage.get(key) ?? null,
    setItemSync: (key: string, value: string) => mockStorage.set(key, value),
    removeItemSync: (key: string) => mockStorage.delete(key),
  },
}));
const mockRefreshFriends = jest.fn(async () => {});
jest.mock('../friends/store', () => ({ refreshFriends: () => mockRefreshFriends() }));

const SAM = { username: 'sam.k', displayName: 'Sam', avatarPath: 'me/one.jpg' };
/** What the cloud does for each function. */
const cloud = (answers: Record<string, unknown>) =>
  sync.callCloud.mockImplementation((async (name: string) => {
    const answer = answers[name];
    if (answer instanceof Error) throw answer;
    return answer;
  }) as never);
const offline = new sync.CloudCallError('offline');

beforeEach(() => {
  mockStorage.clear();
  resetSync({ email: OWNER.email });
  resetProfile();
});

const show = async () => (await renderHook(() => usePerson())).result;

test('says who the owner is, and still knows it offline after a restart', async () => {
  const person = await show();
  expect(person.current).toBeUndefined();
  cloud({ my_profile: SAM });
  await act(() => refreshProfile());
  const sam = { id: 'me', name: 'Sam', username: 'sam.k', pictureUrl: 'https://cloud.example/me/one.jpg', pictureKey: 'me/one.jpg' };
  expect(person.current).toEqual(sam);
  await act(async () => resetProfile());
  cloud({ my_profile: offline });
  const again = await show();
  await act(() => refreshProfile());
  expect(again.current).toEqual(sam);
});

test('is nobody once signed out, and never the one from before', async () => {
  cloud({ my_profile: SAM });
  const person = await show();
  await act(() => refreshProfile());
  await act(async () => setSync({ email: null }));
  expect(person.current).toBeNull();
  cloud({ my_profile: offline });
  await act(async () => setSync({ email: 'other@example.com', userId: 'other' }));
  expect(person.current).toBeUndefined();
});

test('an answer that comes after another account signed in is dropped', async () => {
  let answer = (_: unknown) => {};
  sync.callCloud.mockImplementation((() => new Promise((resolve) => (answer = resolve))) as never);
  const person = await show();
  const asking = refreshProfile();
  await act(async () => {
    setSync({ email: null });
    answer(SAM);
    await asking;
  });
  expect(person.current).toBeNull();
  expect(mockStorage.has(PROFILE_KEY)).toBe(false);
});

test('an answer from before a change does not undo it', async () => {
  cloud({ my_profile: SAM, save_profile: 'ok' });
  const person = await show();
  await act(() => refreshProfile());
  let late = (_: unknown) => {};
  sync.callCloud.mockImplementationOnce((() => new Promise((resolve) => (late = resolve))) as never);
  const asking = refreshProfile();
  await act(async () => {
    expect(await saveProfile({ name: 'Samira', username: 'samira' })).toBe('ok');
    avatarChanged('me', null);
    late(SAM);
    await asking;
  });
  expect(person.current).toMatchObject({ name: 'Samira', username: 'samira', pictureUrl: null });
  // Friends in oevFits can find the owner from now on.
  expect(mockRefreshFriends).toHaveBeenCalled();
});

test.each([
  ['taken', 'taken'], ['bad-name', 'bad-name'], ['bad-username', 'bad-username'], [null, 'unavailable'],
  [offline, 'offline'], [new sync.CloudCallError('signed-out'), 'unavailable'],
])('says why nothing was saved: %s', async (answer, result) => {
  cloud({ save_profile: answer });
  expect(await saveProfile({ name: 'Sam', username: 'sam.k' })).toBe(result);
  expect(mockStorage.has(PROFILE_KEY)).toBe(false);
});

test('a name that only this phone knew stays until the account has one', async () => {
  mockStorage.set('profile.name', 'Sam');
  cloud({ my_profile: { username: null, displayName: null, avatarPath: null } });
  await refreshProfile();
  expect(legacyName()).toBe('Sam');
  cloud({ my_profile: SAM });
  await refreshProfile();
  expect(legacyName()).toBeNull();
});
