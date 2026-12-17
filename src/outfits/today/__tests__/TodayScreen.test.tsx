import { act, render, screen, userEvent } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';
import { setGarments } from '@/wardrobe/browse/testing/mockStorage';
import { setManualWeather } from '@/weather';

import { garment } from '../../engine/testing';
import { resetOutfits, storage, stored } from '../testing';
import { TodayScreen } from '../TodayScreen';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));
jest.mock('@/outfits/storage', () => jest.requireActual('../testing').storage);
// The real hook keeps its list until something changes, and so must this one.
jest.mock('@/wardrobe/storage', () => {
  const { useMemo } = jest.requireActual('react');
  const actual = jest.requireActual('@/wardrobe/browse/testing/mockStorage');
  return {
    ...actual,
    useGarments: (filter: object) => {
      const result = actual.useGarments(filter);
      const garments = useMemo(() => result.garments, [JSON.stringify(result.garments)]);
      return { ...result, garments };
    },
  };
});
jest.mock('expo-haptics', () => ({ ImpactFeedbackStyle: {}, impactAsync: async () => {} }));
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
const ids = () => stored().map(({ id }) => id);

beforeEach(() => {
  resetOutfits();
  mockNavigate.mockClear();
  setManualWeather('cold');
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
  await act(async () => setGarments([...clothes, item('Tee D', 'tshirt')]));
  expect(ids()).toEqual(before);
  const worn = stored()[0]!.items.find(({ slot }) => slot === 'base')!.garmentId;
  await act(async () => setGarments(clothes.map((g) => (g.id === worn ? { ...g, status: 'laundry' } : g))));
  expect(ids().slice(0, 4)).toEqual(before);
  const added = stored().slice(4);
  expect(added.length).toBeGreaterThan(0);
  for (const { items } of added) expect(items.map(({ garmentId }) => garmentId)).not.toContain(worn);
});

test('"Not for me" drops the outfit and brings another', async () => {
  const user = await open();
  await user.press(await button('Not for me'));
  await button('Wear this');
  expect(stored()[0]!.outcome).toBe('rejected');
  expect(stored()).toHaveLength(5);
});

test('"Show others" adds new ones until there are none left', async () => {
  const user = await open();
  for (let i = 0; i < 4 && !screen.queryByText('That is everything that fits today.'); i++) {
    await user.press(await button('Show others'));
  }
  expect(await screen.findByText('That is everything that fits today.')).toBeTruthy();
  const keys = stored().map(({ items }) => items.map(({ garmentId }) => garmentId).join());
  expect(new Set(keys).size).toBe(keys.length);
  expect(keys.length).toBeGreaterThan(4);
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
  await act(async () => setManualWeather('hot'));
  expect(ids()).toEqual(before);
  await user.press(await button('Update outfits'));
  await button('Wear this');
  expect(ids().some((id) => before.includes(id))).toBe(false);
  expect(screen.queryByRole('button', { name: 'Update outfits' })).toBeNull();
});

test('says when the warmest clothes are light', async () => {
  setManualWeather('freezing');
  await open(clothes.map((g) => ({ ...g, warmth: 1 })));
  expect(await screen.findByText('Your warmest clothes are light for today.')).toBeTruthy();
});

test('explains an empty day', async () => {
  const user = await open([]);
  expect(await screen.findByText('No clothes yet')).toBeTruthy();
  await act(async () => setGarments([item('Tee', 'tshirt'), item('Boots', 'shoes', { status: 'laundry' })]));
  expect(await screen.findByText('Your shoes are put away or out of season.')).toBeTruthy();
  await user.press(await button('Add pants'));
  expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/add', params: { category: 'pants' } });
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
