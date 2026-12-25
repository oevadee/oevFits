import { garment, weather } from '@oevfits/core/outfits/engine/testing';
import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Alert, Keyboard } from 'react-native';

import RootLayout from '@/app/_layout';
import TabsLayout from '@/app/(tabs)/_layout';
import TodayLayout from '@/app/(tabs)/(today)/_layout';
import Today from '@/app/(tabs)/(today)/index';
import HistoryLayout from '@/app/(tabs)/history/_layout';
import History from '@/app/(tabs)/history/index';
import DayRoute from '@/app/day/[date]';
import RateRoute from '@/app/rate/[date]';
import { resetOutfits } from '@/outfits/today/testing';
import { failSaving, rated, ratingOf, resetRatings, wornDay } from '@/ratings/ui/testing';
import { phone } from '@/reminders/testing';
import { calendarDate, setManualWeather } from '@/weather';

// The real navigator with the real screens; only the phone and the database are stand-ins.

const mockClothes = { failed: false, retry: jest.fn() };
jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
jest.mock('expo-notifications', () => jest.requireActual('@/reminders/testing').notifications);
jest.mock('@/outfits/storage', () => jest.requireActual('@/outfits/today/testing').storage);
jest.mock('@/ratings/storage', () => jest.requireActual('@/ratings/ui/testing').ratingStorage);
jest.mock('@/ratings/learn', () => ({ loadLearned: async () => ({ taste: {}, pairs: {}, warmthOffset: 0 }) }));
jest.mock('@/taste/load', () => jest.requireActual('@/taste/testing').load);
jest.mock('@/wardrobe/photo/cache', () => ({ clearCaptureCache: () => {} }));
jest.mock('@/wardrobe/storage', () => {
  const { garment: make } = jest.requireActual('@oevfits/core/outfits/engine/testing');
  const garments = ['tshirt', 'hoodie', 'jacket', 'pants', 'shoes'].map((category) => make(category, category));
  const { emptyCounts } = jest.requireActual('@oevfits/core/wardrobe/storage/rows');
  return {
    resolveUri: (path: string) => `file:///${path}`,
    sweepOrphans: async () => {},
    useGarments: () => mockClothes.failed
      ? { garments: [], loading: false, error: 'disk', retry: mockClothes.retry }
      : { garments, loading: false, error: null, retry: mockClothes.retry },
    useGarmentCounts: () => mockClothes.failed
      ? { counts: emptyCounts(), total: 0, loading: false, error: 'disk' }
      : { counts: emptyCounts(), total: garments.length, loading: false, error: null },
    useCategoryCounts: emptyCounts,
  };
});
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
  impactAsync: async () => {},
  selectionAsync: async () => {},
  notificationAsync: async () => {},
}));
jest.mock('expo-location', () => ({}));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: async () => {}, hide: () => {} }));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('expo-sqlite/kv-store', () => {
  const values = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItemSync: (key: string) => values.get(key) ?? null,
      setItemSync: (key: string, value: string) => void values.set(key, value),
    },
  };
});

const Empty = () => null;
const routes = {
  _layout: RootLayout, '(tabs)/_layout': TabsLayout,
  '(tabs)/(today)/_layout': TodayLayout, '(tabs)/(today)/index': Today,
  '(tabs)/wardrobe/_layout': TodayLayout, '(tabs)/wardrobe/index': Empty,
  '(tabs)/history/_layout': HistoryLayout, '(tabs)/history/index': History,
  'rate/[date]': RateRoute, 'day/[date]': DayRoute,
  add: Empty, weather: Empty, 'garment/[id]': Empty, 'edit/[id]': Empty, settings: Empty, 'sign-in': Empty, lock: Empty,
};

const now = new Date();
const daysAgo = (days: number) => calendarDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));
const [today, yesterday, earlier] = [daysAgo(0), daysAgo(1), daysAgo(40)] as [string, string, string];
const clothes = [garment('tshirt', 'tshirt'), garment('pants', 'pants')];
const wearOf = (date: string) => ratingOf(`wear-${date}`);

beforeEach(() => {
  resetOutfits();
  resetRatings();
  phone.reset();
  mockClothes.failed = false;
  setManualWeather('cold');
  jest.restoreAllMocks();
});

async function start() {
  await renderRouter(routes, { initialUrl: '/' });
  return userEvent.setup();
}
type User = ReturnType<typeof userEvent.setup>;
const press = async (user: User, role: 'button' | 'radio', name: string | RegExp) =>
  user.press(await screen.findByRole(role, { name }));
async function fill(user: User) {
  await press(user, 'radio', /^Look 4 of 5/);
  await press(user, 'radio', /^Feel 5 of 5/);
  await press(user, 'radio', /^Comfort 3 of 5/);
  await press(user, 'radio', 'Too cold');
}
const answer = (text: string) =>
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _body, buttons) => {
    buttons?.find((button) => button.text === text)?.onPress?.();
  });

it('rates yesterday from Today in a few taps, and comes back without the card', async () => {
  resetRatings([wornDay(yesterday, clothes)]);
  const user = await start();
  await press(user, 'button', 'Rate yesterday\u2019s outfit');
  expect(screen).toHavePathname(`/rate/${yesterday}`);
  expect(screen.getAllByRole('radio').every(({ props }) => props.accessibilityState.checked === false)).toBe(true);
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await fill(user);
  await press(user, 'button', 'Save');
  await waitFor(() => expect(screen).toHavePathname('/'));
  expect(wearOf(yesterday)).toMatchObject({ look: 4, feel: 5, comfort: 3, warmth: 'cold', note: '' });
  // Said after the first rating only.
  expect(screen.getByText('This shapes your next outfits.')).toBeTruthy();
  await act(async () => router.push(`/rate/${yesterday}`));
  await press(user, 'radio', /^Look 5 of 5/);
  await press(user, 'button', 'Save');
  await waitFor(() => expect(screen).toHavePathname('/'));
  expect(screen.queryByText('This shapes your next outfits.')).toBeNull();
  expect(screen.queryByText('Rate yesterday\u2019s outfit?')).toBeNull();
});

it('asks before losing what was filled in', async () => {
  resetRatings([wornDay(yesterday, clothes)]);
  const user = await start();
  await press(user, 'button', 'Rate yesterday\u2019s outfit');
  await press(user, 'radio', /^Look 2 of 5/);
  const keep = answer('Keep editing');
  await press(user, 'button', 'Cancel');
  expect(keep).toHaveBeenCalledTimes(1);
  expect(screen).toHavePathname(`/rate/${yesterday}`);
  expect(screen.getByRole('radio', { name: /^Look 2 of 5/ })).toBeChecked();
  answer('Discard');
  await press(user, 'button', 'Cancel');
  await waitFor(() => expect(screen).toHavePathname('/'));
  expect(wearOf(yesterday)).toBeNull();
});

it('keeps the form when saving fails', async () => {
  resetRatings([wornDay(yesterday, clothes)]);
  jest.spyOn(console, 'error').mockImplementation(() => {});
  const user = await start();
  await press(user, 'button', 'Rate yesterday\u2019s outfit');
  await fill(user);
  failSaving();
  await press(user, 'button', 'Save');
  expect(await screen.findByText('Your rating was not saved. Try again.')).toBeTruthy();
  expect(screen.getByRole('radio', { name: /^Look 4 of 5/ })).toBeChecked();
});

it('opens the rate screen from the notification that started the app, with Today below it', async () => {
  resetRatings([wornDay(today, clothes)]);
  phone.tap(`reminder.evening.${today}`, { to: 'rate', date: today });
  const user = await start();
  await waitFor(() => expect(screen).toHavePathname(`/rate/${today}`));
  await press(user, 'button', 'Cancel');
  await waitFor(() => expect(screen).toHavePathname('/'));
});

it('keeps what was filled in when the notification is tapped meanwhile', async () => {
  resetRatings([wornDay(today, clothes)]);
  const user = await start();
  const tap = (at: number) =>
    act(async () => phone.tap(`reminder.evening.${today}`, { to: 'rate', date: today }, at));
  await tap(1);
  await press(user, 'radio', /^Look 2 of 5/);
  await tap(2);
  expect(screen.getByRole('radio', { name: /^Look 2 of 5/ })).toBeChecked();
  answer('Discard');
  await press(user, 'button', 'Cancel');
  await waitFor(() => expect(screen).toHavePathname('/'));
});

it('goes to the tab Today from the morning notification, wherever the app was', async () => {
  await start();
  await act(async () => router.navigate('/history'));
  await act(async () => router.push('/settings'));
  await act(async () => phone.tap('reminder.morning', { to: 'today' }));
  await waitFor(() => expect(screen).toHavePathname('/'));
  // On the tabs that were there, not on new ones above the settings.
  expect(router.canDismiss()).toBe(false);
});

it('goes from History to a day, edits its rating and comes back', async () => {
  const rating = rated({ note: 'Warm feet' });
  resetRatings([
    wornDay(yesterday, clothes, { rating, weather: weather(-2) }),
    wornDay(earlier, [garment('gone', 'shoes')]),
  ]);
  const user = await start();
  await act(async () => router.navigate('/history'));
  const rows = screen.getAllByHintText('Opens this day').map(({ props }) => props.accessibilityLabel as string);
  expect(rows[0]).toMatch(/^Yesterday\. Feels like \u22122°\. Look 4 of 5, Feel 5 of 5, Comfort 3 of 5, Just right\./);
  expect(rows[1]).toMatch(/Not rated\. These clothes were deleted$/);
  await press(user, 'button', /^Yesterday/);
  expect(screen).toHavePathname(`/day/${yesterday}`);
  expect(screen.getByText('Warm feet')).toBeTruthy();
  await press(user, 'button', 'Edit rating');
  expect(await screen.findByDisplayValue('Warm feet')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await press(user, 'radio', /^Comfort 5 of 5/);
  await fireEvent.changeText(screen.getByLabelText('Note, optional'), 'Fine after all');
  await press(user, 'button', 'Save');
  await waitFor(() => expect(screen).toHavePathname(`/day/${yesterday}`));
  expect(screen.getByText('Fine after all')).toBeTruthy();
  expect(screen.getByLabelText('Comfort: 5 of 5, Forgot I wore it')).toBeTruthy();
  await press(user, 'button', 'Edit rating');
  answer('Remove');
  await press(user, 'button', 'Remove rating');
  await waitFor(() => expect(screen).toHavePathname(`/day/${yesterday}`));
  expect(wearOf(yesterday)).toBeNull();
  await act(async () => router.back());
  expect(screen).toHavePathname('/history');
});

it('invites to choose an outfit while the history is empty', async () => {
  const user = await start();
  await act(async () => router.navigate('/history'));
  expect(screen.getByText('Nothing worn yet')).toBeTruthy();
  await press(user, 'button', 'Go to Today');
  expect(screen).toHavePathname('/');
});

it('says so when a link leads to a day without an outfit', async () => {
  const user = await start();
  await act(async () => router.push('/rate/nonsense'));
  expect(await screen.findByText('No outfit on this day')).toBeTruthy();
  await press(user, 'button', 'Go back');
  expect(screen).toHavePathname('/');
});

it('offers a way to close the keyboard while writing a note', async () => {
  resetRatings([wornDay(yesterday, clothes)]);
  const user = await start();
  await press(user, 'button', 'Rate yesterday\u2019s outfit');
  expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
  const note = screen.getByLabelText('Note, optional');
  await fireEvent(note, 'focus');
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  await press(user, 'button', 'Done');
  expect(dismiss).toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  await fireEvent(note, 'blur');
  expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
});

it('never calls clothes deleted when they could not be loaded', async () => {
  mockClothes.failed = true;
  resetRatings([wornDay(yesterday, clothes)]);
  const user = await start();
  await act(async () => router.navigate('/history'));
  expect(screen.getByText('Your history could not be loaded')).toBeTruthy();
  for (const path of [`/day/${yesterday}`, `/rate/${yesterday}`] as const) {
    await act(async () => router.push(path));
    expect(screen.getAllByText(/^Your clothes could not be loaded\./).length).toBeGreaterThan(0);
    expect(screen.queryByText(/deleted/)).toBeNull();
    expect(screen.queryByLabelText(/deleted/)).toBeNull();
  }
  await user.press(screen.getAllByRole('button', { name: 'Try again' }).at(-1)!);
  expect(mockClothes.retry).toHaveBeenCalled();
});

it('shares a day as a picture from its header', async () => {
  resetRatings([wornDay(yesterday, clothes)]);
  await start();
  await act(async () => router.push(`/day/${yesterday}`));
  // iOS draws the header, so the button is a prop of it and not a view.
  const headers = screen.container.queryAll(({ props }) => Array.isArray(props.headerRightBarButtonItems));
  const [button] = headers.at(-1)!.props.headerRightBarButtonItems;
  expect(button).toMatchObject({ accessibilityLabel: 'Share as picture' });
  expect(button.disabled).not.toBe(true);
});
