import { garment } from '@oevfits/core/outfits/engine/testing';
import { act, configure, fireEvent, render, renderHook, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { Alert, Dimensions } from 'react-native';

import { ThemeProvider } from '@/theme';
import { rated, ratingOf, ratingStorage, resetRatings, wornDay } from '@/ratings/ui/testing';
import { setGarments } from '@/wardrobe/browse/testing/mockStorage';
import { calendarDate, setManualWeather } from '@/weather';

import { setOccasionsEnabled } from '@/profile/occasions';

import { getLocks, unlockAll } from '../../lock/store';
import { resetOutfits, settled, storage, stored } from '../testing';
import { RejectedOutfits } from '../RejectedOutfits';
import { TodayScreen } from '../TodayScreen';
import { useToday } from '../useToday';

// Everything here waits for real storage and drawing, which takes a while on a busy machine.
jest.setTimeout(30_000);
configure({ asyncUtilTimeout: 5000 });

const mockNavigate = jest.fn();
const mockState = { error: null as string | null, retry: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));
jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
jest.mock('@/ratings/storage', () => jest.requireActual('@/ratings/ui/testing').ratingStorage);
jest.mock('@/ratings/learn', () => ({ loadLearned: async () => ({ taste: {}, pairs: {}, warmthOffset: 0 }) }));
jest.mock('@/taste/load', () => jest.requireActual('@/taste/testing').load);
jest.mock('@/outfits/storage', () => jest.requireActual('../testing').storage);
// The real hook keeps its list until something changes, and so must this one.
jest.mock('@/wardrobe/storage', () => {
  const { useMemo } = jest.requireActual('react');
  const actual = jest.requireActual('@/wardrobe/browse/testing/mockStorage');
  return {
    ...actual,
    useGarments: (filter: object) => {
      const result = actual.useGarments(filter);
      // eslint-disable-next-line react-hooks/exhaustive-deps -- The words of the list stand for the list.
      const garments = useMemo(() => result.garments, [JSON.stringify(result.garments)]);
      return { ...result, garments, error: mockState.error, retry: mockState.retry };
    },
  };
});
const mockShareOutfit = jest.fn();
jest.mock('@/share', () => ({
  ...jest.requireActual('@/share'),
  useShareOutfit: () => ({ share: mockShareOutfit, sharing: false, card: null }),
}));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
  impactAsync: async () => {},
  selectionAsync: async () => {},
  notificationAsync: async () => {},
}));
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

const item = (id: string, category: Parameters<typeof garment>[1], patch = {}) =>
  garment(id, category, { name: id, seasons: [], ...patch });
const clothes = [
  item('Tee A', 'tshirt'), item('Tee B', 'tshirt'), item('Tee C', 'tshirt'), item('Hoodie', 'hoodie'),
  item('Jacket', 'jacket'), item('Jeans', 'pants'), item('Chinos', 'pants'), item('Runners', 'shoes'),
];

async function open(garments = clothes) {
  setGarments(garments);
  await render(<TodayScreen />, { wrapper: ThemeProvider });
  return userEvent.setup();
}
const button = (name: string | RegExp) => screen.findByRole('button', { name });
/** Changes to clothes or weather, and time for the storage to follow. */
const change = async (work: () => void) => {
  await act(async () => {
    work();
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
};
const ids = () => stored().map(({ id }) => id);

beforeEach(async () => {
  await settled();
  resetOutfits();
  resetRatings();
  jest.restoreAllMocks();
  mockNavigate.mockClear();
  mockShareOutfit.mockClear();
  mockState.error = null;
  setManualWeather('cold');
  unlockAll();
  setOccasionsEnabled(false);
});

test('offers four outfits with a reason, and keeps them when the screen opens again', async () => {
  await open();
  await button('Wear this');
  expect(screen.getByText(/ for 4 degrees/)).toBeTruthy();
  expect(stored()).toHaveLength(4);
  const before = ids();
  await screen.unmount();
  await open();
  await button('Wear this');
  expect(ids()).toEqual(before);
});

test('keeps the shown outfits when clothes are added, and replaces one that went into the laundry', async () => {
  await open();
  await button('Wear this');
  const before = ids();
  await change(() => setGarments([...clothes, item('Tee D', 'tshirt')]));
  expect(ids()).toEqual(before);
  const worn = stored()[0]!.items.find(({ slot }) => slot === 'base')!.garmentId;
  await change(() => setGarments(clothes.map((g) => (g.id === worn ? { ...g, status: 'laundry' } : g))));
  expect(ids().slice(0, 4)).toEqual(before);
  await waitFor(() => expect(stored().length).toBeGreaterThan(4));
  const added = stored().slice(4);
  for (const { items } of added) expect(items.map(({ garmentId }) => garmentId)).not.toContain(worn);
});

test('"Not for me" drops the outfit and brings another', async () => {
  const user = await open();
  await user.press(await button('Not for me'));
  await waitFor(() => expect(stored()).toHaveLength(5));
  expect(stored()[0]!.outcome).toBe('rejected');
});

/** What VoiceOver reads for the page on screen. */
const page = () => screen.getByLabelText(/^Outfit \d+ of \d+:/).props.accessibilityLabel as string;
const namesOf = (index: number) => stored()[index]!.items.map(({ garmentId }) => garmentId);

const position = () => screen.getByLabelText('Outfit').props.accessibilityValue.text as string;
const { width } = Dimensions.get('window');
/** What iOS reports when the list has stopped at a page. */
const stopAt = (index: number) =>
  fireEvent(screen.getByTestId('outfit-pager'), 'momentumScrollEnd', {
    nativeEvent: { contentOffset: { x: index * width, y: 0 } },
  });
const chosen = () => stored().findIndex(({ outcome }) => outcome === 'chosen');

test('"Show others" brings a new set from its first page, and wears the one on screen', async () => {
  const user = await open();
  await button('Wear this');
  await stopAt(2);
  const before = ids();
  await user.press(await button('Show others'));
  await waitFor(() => expect(ids().some((id) => before.includes(id))).toBe(false));
  expect(stored()).toHaveLength(4);
  await waitFor(() => expect(position()).toBe('1 of 4'));
  await stopAt(1);
  expect(position()).toBe('2 of 4');
  await user.press(await button('Wear this'));
  await screen.findByText('Wearing today');
  expect(chosen()).toBe(1);
});

test('the outfit that was put on can be shared as a picture', async () => {
  const user = await open();
  expect(screen.queryByRole('button', { name: 'Share as picture' })).toBeNull();
  await user.press(await button('Wear this'));
  await screen.findByText('Wearing today');
  await user.press(await button('Share as picture'));
  expect(mockShareOutfit).toHaveBeenCalledTimes(1);
  const [{ garments, date, weather, title }] = mockShareOutfit.mock.calls[0];
  expect(garments.map(({ id }: { id: string }) => id).sort()).toEqual(
    stored()[chosen()]!.items.map(({ garmentId }) => garmentId).sort(),
  );
  expect(date).not.toMatch(/Today/);
  expect(weather).toMatch(/^Feels like /);
  expect(title).toBe('Today\u2019s outfit');
});

test('wears the outfit on screen when iOS stopped at another page', async () => {
  const user = await open();
  await button('Wear this');
  await stopAt(3);
  expect(position()).toMatch(/^4 of /);
  await user.press(await button('Wear this'));
  await screen.findByText('Wearing today');
  expect(chosen()).toBe(3);
});

test('stays with the outfit on screen when one before it goes', async () => {
  const user = await open([...clothes, item('Sweater', 'sweater'), item('Cords', 'pants')]);
  await button('Wear this');
  await stopAt(3);
  expect(position()).toBe('4 of 4');
  const { id } = stored()[3]!;
  await change(() => void storage.rejectOutfit(stored()[0]!.id));
  await waitFor(() => expect(position()).toMatch(/^3 of /));
  await user.press(await button('Wear this'));
  await screen.findByText('Wearing today');
  expect(stored()[chosen()]!.id).toBe(id);
});

test('"Show others" ends when there are none left', async () => {
  const user = await open(clothes.filter(({ id }) => !['Tee B', 'Tee C', 'Chinos'].includes(id)));
  await button('Wear this');
  const before = ids();
  await user.press(await button('Show others'));
  expect(await screen.findByText('That is everything that fits today.')).toBeTruthy();
  expect(ids()).toEqual(before);
  const keys = stored().map(({ items }) => items.map(({ garmentId }) => garmentId).join());
  expect(new Set(keys).size).toBe(keys.length);
});

test('reads the outfit first, then its garments from top to bottom', async () => {
  await open();
  await button('Wear this');
  const labels = within(screen.getByTestId('outfit-pager'))
    .getAllByLabelText(/./)
    .map(({ props }) => props.accessibilityLabel as string);
  expect(labels).toEqual([page(), ...namesOf(0)]);
});

test('opens the garment that was tapped', async () => {
  const user = await open();
  await user.press((await screen.findAllByRole('button', { name: 'Hoodie' }))[0]!);
  expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/garment/[id]', params: { id: 'Hoodie' } });
});

test('other weather asks first, and never changes the outfits by itself', async () => {
  const user = await open();
  await button('Wear this');
  const before = ids();
  await change(() => setManualWeather('hot'));
  expect(ids()).toEqual(before);
  await user.press(await button('Update outfits'));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Update outfits' })).toBeNull());
  expect(ids().some((id) => before.includes(id))).toBe(false);
});

test('says when the warmest clothes are light, but nothing about them for other weather', async () => {
  setManualWeather('freezing');
  await open(clothes.map((g) => ({ ...g, warmth: 1 })));
  expect(await screen.findByText(/^Your warmest clothes, but still light for /)).toBeTruthy();
  await change(() => setManualWeather('mild'));
  expect(await screen.findByText('The weather is different from when these were chosen.')).toBeTruthy();
  expect(screen.queryByText(/ degrees?[,.]/)).toBeNull();
  // Another set is made for this weather.
  await userEvent.setup().press(await button('Show others'));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Update outfits' })).toBeNull());
});

test('explains an empty day', async () => {
  const user = await open([]);
  expect(await screen.findByText('No clothes yet')).toBeTruthy();
  await change(() => setGarments([item('Tee', 'tshirt'), item('Boots', 'shoes', { status: 'laundry' })]));
  expect(await screen.findByText('Your shoes are put away or out of season.')).toBeTruthy();
  await user.press(await button('Add pants'));
  expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/add', params: { category: 'pants' } });
});

test('with occasions on, an occasion picks only the clothes tagged with it, and All takes it back', async () => {
  setOccasionsEnabled(true);
  const tagged = clothes.map((g) => (g.id === 'Runners' ? g : { ...g, occasions: ['work' as const] }));
  const user = await open(tagged);
  await screen.findAllByRole('button', { name: /^Wear/ });
  await user.press(await button('Work'));
  expect(await screen.findByText('No shoes tagged Work yet.')).toBeTruthy();
  await user.press(await button('Use All'));
  expect((await screen.findAllByRole('button', { name: /^Wear/ })).length).toBeGreaterThan(0);
});

test('shows nothing about occasions while they are off', async () => {
  await open();
  await screen.findAllByRole('button', { name: /^Wear/ });
  expect(screen.queryByRole('button', { name: 'Work' })).toBeNull();
});

test('says so when there are only a few outfits', async () => {
  await open(clothes.filter(({ id }) => !['Tee B', 'Tee C', 'Chinos'].includes(id)));
  expect(await screen.findByText(/^Only (one|2) outfits? fits? today\./)).toBeTruthy();
});

test('offers to try again when saving fails', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  const choose = jest.spyOn(storage, 'chooseOutfit').mockRejectedValueOnce(new Error('disk full'));
  const user = await open();
  await user.press(await button('Wear this'));
  await user.press(await button('Try again'));
  expect(await button('Wear this')).toBeTruthy();
  choose.mockRestore();
  jest.restoreAllMocks();
});

test('reads the garments again after they could not be loaded', async () => {
  mockState.error = 'locked';
  const user = await open();
  await user.press(await button('Try again'));
  expect(mockState.retry).toHaveBeenCalledTimes(1);
});

const atHour = (hour: number) => jest.spyOn(Date.prototype, 'getHours').mockReturnValue(hour);
const today = () => calendarDate();
const yesterday = () => {
  const now = new Date();
  return calendarDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
};
const QUESTION = 'Rate yesterday\u2019s outfit?';

test('asks about yesterday until it is skipped, and then never again', async () => {
  resetRatings([wornDay(yesterday(), clothes.slice(0, 1))]);
  const user = await open();
  await button('Wear this');
  await user.press(await button('Rate yesterday\u2019s outfit'));
  expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/rate/[date]', params: { date: yesterday() } });
  await user.press(await button('Skip'));
  expect(screen.queryByText(QUESTION)).toBeNull();
  expect(ratingOf(`wear-${yesterday()}`)).toBeNull();
  await screen.unmount();
  await open();
  await button('Wear this');
  expect(screen.queryByText(QUESTION)).toBeNull();
});

test('offers to rate today from 17:00, and then shows the rating', async () => {
  const hour = atHour(16);
  const user = await open();
  await user.press(await button('Wear this'));
  await button('Change');
  expect(screen.queryByRole('button', { name: 'Rate it' })).toBeNull();
  // Not a question about yesterday either.
  expect(screen.queryByText(QUESTION)).toBeNull();
  await screen.unmount();
  hour.mockReturnValue(17);
  await open();
  await user.press(await button('Rate it'));
  expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/rate/[date]', params: { date: today() } });
  await change(() => void ratingStorage.saveRating(`wear-${stored()[chosen()]!.id}`, rated()));
  expect(await screen.findByText('Look 4 \u00B7 Feel 5 \u00B7 Comfort 3 \u00B7 Just right')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Edit rating' })).toBeTruthy();
});

test('asks before another outfit takes the place of a rated one', async () => {
  const user = await open();
  await user.press(await button('Wear this'));
  await button('Change');
  await change(() => void ratingStorage.saveRating(`wear-${stored()[chosen()]!.id}`, rated()));
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await user.press(await button('Change'));
  expect(chosen()).toBeGreaterThanOrEqual(0);
  alert.mock.calls[0]![2]!.find(({ text }) => text === 'Change')!.onPress!();
  expect(await button('Wear this')).toBeTruthy();
});

test('asks too when the rated outfit is out of sight, since one of its garments was deleted', async () => {
  resetRatings([wornDay(today(), clothes.slice(0, 1), { rating: rated() })]);
  const user = await open();
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await user.press(await button('Wear this'));
  await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
  expect(chosen()).toBe(-1);
  await act(async () => alert.mock.calls[0]![2]!.find(({ text }) => text === 'Wear this')!.onPress!());
  await screen.findByText('Wearing today');
});

test('changes nothing when the rating cannot be checked', async () => {
  const user = await open();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(ratingStorage, 'getWornDay').mockRejectedValueOnce(new Error('disk'));
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await user.press(await button('Wear this'));
  await waitFor(() => expect(alert).toHaveBeenCalledWith('Could not change the outfit', 'Please try again.'));
  expect(chosen()).toBe(-1);
});

test('"Not for me" to everything can be taken back, on Today and in Settings', async () => {
  const few = [clothes[0]!, clothes[3]!, clothes[4]!, clothes[5]!, clothes[7]!];
  const user = await open(few);
  for (let i = 0; i < 12 && !screen.queryByText('Nothing left for today'); i++) {
    const reject = screen.queryByRole('button', { name: 'Not for me' });
    if (reject) await user.press(reject);
    await change(() => {});
  }
  expect(screen.getByText('You said "Not for me" to the other outfits.')).toBeTruthy();
  const { length } = stored();
  await user.press(await button('Bring them back'));
  expect(await button('Wear this')).toBeTruthy();
  expect(stored().slice(0, length).every(({ outcome }) => outcome === 'shown')).toBe(true);

  await screen.unmount();
  await render(<RejectedOutfits />, { wrapper: ThemeProvider });
  expect(screen.queryByText(/Not for me/)).toBeNull();
  await change(() => void storage.rejectOutfit(stored()[0]!.id));
  expect(screen.getByText('You said "Not for me" to 1 outfit.')).toBeTruthy();
  await user.press(await button('Bring it back'));
  await waitFor(() => expect(screen.queryByText(/Not for me/)).toBeNull());
});

test('a long press locks a garment in: every outfit wears it, until its chip unlocks it', async () => {
  const user = await open();
  await button('Wear this');
  const [pants] = screen.getAllByRole('button', { name: /^(Jeans|Chinos)$/ });
  const name = pants!.props.accessibilityLabel as string;
  await act(async () => {
    fireEvent(pants!, 'longPress');
  });
  expect(getLocks().map(({ id }) => id)).toEqual([name]);
  await waitFor(() => {
    for (const tile of screen.getAllByLabelText(/^Outfit \d+ of \d+:/)) {
      expect(tile.props.accessibilityLabel).toContain(name);
    }
  });
  expect(screen.getAllByRole('button', { name: `${name}, locked in` }).length).toBeGreaterThan(0);
  await user.press(await button(`Unlock ${name}`));
  expect(getLocks()).toHaveLength(0);
  expect(await button('Lock in a garment')).toBeTruthy();
});

test('two quick taps save only once', async () => {
  setGarments(clothes);
  const reject = jest.spyOn(storage, 'rejectOutfit');
  const { result } = await renderHook(() => useToday(), { wrapper: ThemeProvider });
  await waitFor(() => expect(result.current.plan?.outfits.length).toBe(4));
  const [first, second] = result.current.plan!.outfits;
  await act(async () => {
    const { reject: tap } = result.current;
    await Promise.all([tap(first!), tap(second!)]);
  });
  expect(reject).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(result.current.busy).toBe(false));
  await act(async () => {
    await result.current.reject(second!);
  });
  expect(reject).toHaveBeenCalledTimes(2);
});
