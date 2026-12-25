import { act, fireEvent, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import RootLayout from '@/app/_layout';
import TabsLayout from '@/app/(tabs)/_layout';
import TodayLayout from '@/app/(tabs)/(today)/_layout';
import WardrobeLayout from '@/app/(tabs)/wardrobe/_layout';
import Wardrobe from '@/app/(tabs)/wardrobe/index';
import Profile from '@/app/profile';
import Settings from '@/app/settings';
import SignIn from '@/app/sign-in';
import Onboarding from '@/app/onboarding';
import Welcome from '@/app/welcome';
import { getChosenCategories, PRESETS, resetCategories, setCategories, tidy } from '@/profile/categories';
import { getOccasionsEnabled, resetOccasionsEnabled, setOccasionsEnabled } from '@/profile/occasions';
import { resetProfile } from '@/social/account/profile';
import { resetFriends } from '@/social/friends/store';
import { OWNER, resetSync, setSync, sync } from '@/sync/ui/testing';

// Signing in with the real navigator. Only the cloud, the phone and the database are stand-ins.

jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
jest.mock('@/wardrobe/photo/cache', () => ({ clearCaptureCache: () => {} }));
jest.mock('@/wardrobe/storage', () => {
  const { emptyCounts } = jest.requireActual('@oevfits/core/wardrobe/storage/rows');
  return {
    getMissingPhotoCount: async () => 0,
    resolveUri: (path: string) => `file:///${path}`,
    sweepOrphans: async () => {},
    useGarments: () => ({ garments: [], loading: false, error: null }),
    useGarmentCounts: () => ({ counts: emptyCounts(), total: 0, loading: false, error: null }),
    useCategoryCounts: emptyCounts,
  };
});
jest.mock('@/outfits/storage', () => jest.requireActual('@/outfits/today/testing').storage);
jest.mock('@/ratings/storage', () => jest.requireActual('@/ratings/ui/testing').ratingStorage);
jest.mock('@/taste/load', () => jest.requireActual('@/taste/testing').load);
jest.mock('expo-notifications', () => jest.requireActual('@/reminders/testing').notifications);
jest.mock('@react-native-community/datetimepicker', () => 'DateTimePicker');
jest.mock('expo-sharing', () => ({ shareAsync: async () => {} }));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {}, NotificationFeedbackType: {}, impactAsync: async () => {}, notificationAsync: async () => {},
  selectionAsync: async () => {},
}));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: async () => {}, hide: () => {} }));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));

const Empty = () => null;
const routes = {
  _layout: RootLayout, '(tabs)/_layout': TabsLayout,
  '(tabs)/(today)/_layout': TodayLayout, '(tabs)/(today)/index': Empty,
  '(tabs)/history/_layout': Empty, '(tabs)/history/index': Empty,
  '(tabs)/wardrobe/_layout': WardrobeLayout, '(tabs)/wardrobe/index': Wardrobe,
  add: Empty, 'edit/[id]': Empty, 'garment/[id]': Empty, 'rate/[date]': Empty, 'day/[date]': Empty, weather: Empty,
  settings: Settings, profile: Profile, 'sign-in': SignIn, lock: () => null, welcome: Welcome, onboarding: Onboarding,
};

beforeEach(() => {
  resetSync();
  resetCategories();
  resetProfile();
  resetFriends();
  resetOccasionsEnabled();
  setOccasionsEnabled(false, { fromCloud: true });
});

async function start() {
  await renderRouter(routes, { initialUrl: '/wardrobe' });
  return userEvent.setup();
}
const press = async (user: Awaited<ReturnType<typeof start>>, name: string) =>
  user.press(await screen.findByRole('button', { name }));
async function fillIn(user: Awaited<ReturnType<typeof start>>) {
  await user.type(await screen.findByLabelText('Email'), OWNER.email);
  await user.type(screen.getByLabelText('Password'), OWNER.password);
}

it('starts syncing once, when the app opens', async () => {
  await start();
  await act(async () => router.push('/settings'));
  expect(sync.startSync).toHaveBeenCalledTimes(1);
});

it('opens Settings from the profile, signs in there and comes back to it', async () => {
  const user = await start();
  // Every tab has the button; the wardrobe comes last and is the one on screen.
  await user.press((await screen.findAllByRole('button', { name: 'Profile' })).at(-1)!);
  expect(screen).toHavePathname('/profile');
  await press(user, 'Settings');
  expect(screen).toHavePathname('/settings');
  await press(user, 'Sign in');
  expect(screen).toHavePathname('/sign-in');
  await fillIn(user);
  await press(user, 'Sign in');
  expect(screen).toHavePathname('/settings');
  expect(await screen.findByText(OWNER.email)).toBeTruthy();
  expect(await screen.findByRole('button', { name: 'Sign out' })).toBeTruthy();
});

it('signs in from the profile and comes back to it', async () => {
  const user = await start();
  await user.press((await screen.findAllByRole('button', { name: 'Profile' })).at(-1)!);
  await press(user, 'Sign in');
  await fillIn(user);
  await press(user, 'Sign in');
  expect(screen).toHavePathname('/profile');
  expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
});

it('shows who is signed in, and saves a new name from Settings', async () => {
  const saved = { username: 'sam.k', displayName: 'Sam', avatarPath: null as string | null };
  setSync({ email: OWNER.email });
  sync.callCloud.mockImplementation((async (name: string, args: Record<string, string>) => {
    if (name === 'my_profile') return { ...saved };
    if (name !== 'save_profile') return null;
    Object.assign(saved, { username: args.p_username, displayName: args.p_display_name });
    return 'ok';
  }) as never);
  const user = await start();
  await user.press((await screen.findAllByRole('button', { name: 'Profile' })).at(-1)!);
  expect(await screen.findByText('Sam')).toBeTruthy();
  expect(screen.getByText('@sam.k')).toBeTruthy();
  await press(user, 'Settings');
  await user.clear(await screen.findByLabelText('Name'));
  await user.type(screen.getByLabelText('Name'), 'Samira');
  await press(user, 'Save');
  expect(await screen.findByRole('button', { name: 'Saved' })).toBeTruthy();
  await act(async () => router.back());
  expect(await screen.findByText('Samira')).toBeTruthy();
});

it('signs in from the empty wardrobe and waits for the clothes there', async () => {
  const user = await start();
  await press(user, 'Already have a wardrobe? Sign in');
  await fillIn(user);
  await press(user, 'Sign in');
  expect(screen).toHavePathname('/wardrobe');
  expect(await screen.findByText('Getting your wardrobe…')).toBeTruthy();
});

it('forgets the password when the sign-in is closed', async () => {
  const user = await start();
  await press(user, 'Already have a wardrobe? Sign in');
  await fillIn(user);
  await press(user, 'Cancel');
  expect(screen).toHavePathname('/wardrobe');
  await press(user, 'Already have a wardrobe? Sign in');
  expect((await screen.findByLabelText('Password')).props.value).toBe('');
});

it('marks the profile button only when the cloud needs the owner', async () => {
  await start();
  await act(async () => setSync({ email: OWNER.email, problem: 'offline' }));
  expect(screen.queryByRole('button', { name: 'Profile, cloud sync needs you' })).toBeNull();
  await act(async () => setSync({ problem: 'refused' }));
  expect(screen.getAllByRole('button', { name: 'Profile, cloud sync needs you' }).length).toBeGreaterThan(0);
});

it('asks to sign in before anything else, and opens the app after', async () => {
  setSync({ checked: true });
  const user = await start();
  expect(screen).toHavePathname('/welcome');
  expect(await screen.findByText('Welcome to oevFits')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  await fillIn(user);
  await press(user, 'Sign in');
  expect(screen).toHavePathname('/');
});

it('signing out goes back to the welcome screen', async () => {
  setSync({ checked: true, email: OWNER.email, knownEmail: OWNER.email });
  await start();
  expect(screen).toHavePathname('/wardrobe');
  await act(async () => sync.signOut());
  expect(screen).toHavePathname('/welcome');
});

it('a build without cloud settings needs no account', async () => {
  setSync({ checked: true, configured: false });
  await start();
  expect(screen).toHavePathname('/wardrobe');
});

describe('onboarding', () => {
  const synced = { checked: true, email: OWNER.email, knownEmail: OWNER.email, lastSyncedAt: 1 };
  // What `my_profile` answers for somebody who is new to every oev app.
  const nobody = { username: null, displayName: null, avatarPath: null };
  const answer = async (name: string) => (name === 'my_profile' ? nobody : name === 'save_profile' ? 'ok' : null);

  it('comes once after the first sign-in, and chooses the categories', async () => {
    setSync(synced);
    sync.callCloud.mockImplementation(answer as never);
    const user = await start();
    expect(screen).toHavePathname('/onboarding');
    await user.type(await screen.findByLabelText('Name'), 'Sam');
    await user.type(screen.getByLabelText('Username'), 'Sam.K');
    await press(user, 'Next');
    expect(sync.callCloud).toHaveBeenCalledWith('save_profile', { p_username: 'sam.k', p_display_name: 'Sam' });
    await press(user, 'Womenswear');
    expect(await screen.findByText('Your categories')).toBeTruthy();
    await act(async () => fireEvent(screen.getByLabelText('Handbag'), 'valueChange', false));
    await press(user, 'Next');
    expect(await screen.findByText('Do you dress differently for work, sport or going out?')).toBeTruthy();
    await user.press(screen.getByRole('radio', { name: 'Yes' }));
    expect(await screen.findByText('Weather')).toBeTruthy();
    await press(user, 'Skip');
    expect(await screen.findByText('Reminders')).toBeTruthy();
    await press(user, 'Next');
    await press(user, 'Later');
    expect(screen).toHavePathname('/');
    expect(getOccasionsEnabled()).toBe(true);
    expect(getChosenCategories()).toEqual(tidy(PRESETS.womenswear.filter((category) => category !== 'handbag')));
  });

  it('can go back a step', async () => {
    setSync(synced);
    sync.callCloud.mockImplementation(answer as never);
    const user = await start();
    await press(user, 'Skip');
    await press(user, 'Back');
    expect(await screen.findByLabelText('Name')).toBeTruthy();
  });

  it('shows what another oev app knows already, and goes on without an answer', async () => {
    setSync(synced);
    sync.callCloud.mockImplementation((async (name: string) => {
      if (name === 'my_profile') return { username: 'sam.k', displayName: 'Sam', avatarPath: null };
      throw new sync.CloudCallError('offline');
    }) as never);
    const user = await start();
    expect(await screen.findByDisplayValue('sam.k')).toBeTruthy();
    expect(screen.getByLabelText('Name').props.value).toBe('Sam');
    await press(user, 'Next');
    expect(await screen.findByText(/No connection/)).toBeTruthy();
    await press(user, 'Skip');
    expect(await screen.findByRole('button', { name: 'Womenswear' })).toBeTruthy();
  });

  it('never shows an empty name form when the cloud did not answer', async () => {
    setSync(synced);
    sync.callCloud.mockImplementation((async () => {
      throw new sync.CloudCallError('offline');
    }) as never);
    const user = await start();
    expect(await screen.findByText('Your profile loads when you are online.')).toBeTruthy();
    expect(screen.queryByLabelText('Name')).toBeNull();
    sync.callCloud.mockImplementation((async (name: string) =>
      name === 'my_profile' ? { username: 'sam.k', displayName: 'Sam', avatarPath: null } : null) as never);
    await press(user, 'Load your profile again');
    expect(await screen.findByDisplayValue('sam.k')).toBeTruthy();
    expect(screen.getByLabelText('Name').props.value).toBe('Sam');
  });

  it('goes on without a profile when the cloud does not answer', async () => {
    setSync(synced);
    sync.callCloud.mockImplementation((async () => {
      throw new sync.CloudCallError('offline');
    }) as never);
    const user = await start();
    await press(user, 'Skip');
    expect(await screen.findByRole('button', { name: 'Womenswear' })).toBeTruthy();
  });

  it('is not shown to an account that already chose, or before the first sync', async () => {
    setSync({ ...synced, lastSyncedAt: null });
    await start();
    expect(screen).toHavePathname('/wardrobe');
    await act(async () => setCategories(PRESETS.menswear));
    await act(async () => setSync({ lastSyncedAt: 2 }));
    expect(screen).toHavePathname('/wardrobe');
  });
});
