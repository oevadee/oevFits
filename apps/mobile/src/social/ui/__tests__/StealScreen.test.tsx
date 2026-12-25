import { render, screen, userEvent } from '@testing-library/react-native';

import { resetSync } from '@/sync/ui/testing';
import { ThemeProvider } from '@/theme';

import * as api from '../../posts/api';
import type { Post } from '../../posts/api';
import { resetFeed } from '../../posts/feed';
import { StealScreen } from '../StealScreen';

const mockNavigate = jest.fn();
const mockClothes = { failed: false, retry: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => ({ navigate: mockNavigate }),
  useLocalSearchParams: () => ({ id: 'post-1' }),
}));
jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
jest.mock('@/wardrobe/storage', () => {
  const { garment: make } = jest.requireActual('@oevfits/core/outfits/engine/testing');
  const mine = [
    make('navy-tee', 'tshirt', { colors: [{ hex: '#1F2A44', share: 1 }] }),
    make('white-tee', 'tshirt', { colors: [{ hex: '#F5F5F5', share: 1 }] }),
    make('jeans', 'pants', { colors: [{ hex: '#3B5B8C', share: 1 }] }),
    make('sneakers', 'shoes', { colors: [{ hex: '#FFFFFF', share: 1 }] }),
  ];
  return { resolveUri: (path: string) => `file:///documents/${path}`, useGarments: () => mockClothes.failed
    ? { garments: [], loading: false, error: 'disk', retry: mockClothes.retry }
    : { garments: mine, loading: false, error: null, retry: mockClothes.retry } };
});
jest.mock('@/profile/useCategories', () => ({ useEnabledCategories: () => jest.requireActual('@oevfits/core/wardrobe/types').CATEGORIES }));
jest.mock('@/weather', () => ({ useDayWeather: () => ({ date: '2026-12-18', weather: null }) }));
jest.mock('@/ratings/storage', () => ({ getWornDay: async () => null }));
const mockSave = jest.fn();
const mockChoose = jest.fn(async () => true);
jest.mock('@/outfits/storage', () => ({
  saveDayOutfits: (...args: unknown[]) => mockSave(...args),
  chooseOutfit: (...args: unknown[]) => mockChoose(...(args as [])),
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

const look: Post = {
  id: 'post-1', userId: 'maja', username: 'maja.k', displayName: 'Maja', avatarPath: null, date: '2026-12-17',
  items: [
    { slot: 'base', category: 'tshirt', colors: [{ hex: '#1C2541', share: 1 }], pattern: 'solid', warmth: 1, path: 'm/0', width: 1, height: 1 },
    { slot: 'bottom', category: 'pants', colors: [{ hex: '#3A5A8A', share: 1 }], pattern: 'solid', warmth: 2, path: 'm/1', width: 1, height: 1 },
    { slot: 'shoes', category: 'heels', colors: [{ hex: '#000000', share: 1 }], pattern: 'solid', warmth: 1, path: 'm/2', width: 1, height: 1 },
  ],
  weather: null, photoPath: null, createdAt: '', hearts: 0, hearted: false, comments: 0, mine: false,
};
jest.mock('../../posts/api', () => ({ ...jest.requireActual('../../posts/api'), fetchPost: jest.fn(async () => look) }));

beforeEach(() => {
  resetSync({ email: 'me@example.com', checked: true });
  resetFeed();
  jest.clearAllMocks();
  mockSave.mockImplementation(async (_date: string, plans: { items: unknown[] }[]) => [
    { id: 'old', date: '2026-12-18', outcome: 'shown', items: [] },
    { id: 'stolen', date: '2026-12-18', outcome: 'shown', items: plans[0]!.items },
  ]);
});

test('builds the closest outfit from your clothes, and wears it', async () => {
  await render(<StealScreen />, { wrapper: ThemeProvider });
  const user = userEvent.setup();
  expect(await screen.findByText(/closest you have to Maja/)).toBeTruthy();
  // The navy T-shirt is closer to her navy top than the white one. Shoes stand in for heels.
  await user.press(screen.getByRole('button', { name: 'Wear this' }));
  const [date, [plan]] = mockSave.mock.calls[0]!;
  expect(date).toBe('2026-12-18');
  expect(plan.items.map(({ garmentId }: { garmentId: string }) => garmentId)).toEqual(['navy-tee', 'jeans', 'sneakers']);
  expect(mockChoose).toHaveBeenCalledWith('stolen', null);
  expect(mockNavigate).toHaveBeenCalledWith('/');
});

test('Try another brings the next closest', async () => {
  await render(<StealScreen />, { wrapper: ThemeProvider });
  const user = userEvent.setup();
  await user.press(await screen.findByRole('button', { name: 'Try another' }));
  await user.press(screen.getByRole('button', { name: 'Wear this' }));
  const [, [plan]] = mockSave.mock.calls[0]!;
  expect(plan.items.map(({ garmentId }: { garmentId: string }) => garmentId)).toContain('white-tee');
});

test('tries again when the fit could not be loaded', async () => {
  (api.fetchPost as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  await render(<StealScreen />, { wrapper: ThemeProvider });
  const user = userEvent.setup();
  expect(await screen.findByText('This fit could not be loaded')).toBeTruthy();
  await user.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText(/closest you have to Maja/)).toBeTruthy();
});

test('never says that nothing is close when the clothes could not be loaded', async () => {
  mockClothes.failed = true;
  await render(<StealScreen />, { wrapper: ThemeProvider });
  expect(await screen.findByText('Your clothes could not be loaded')).toBeTruthy();
  expect(screen.queryByText('Nothing close in your wardrobe')).toBeNull();
  await userEvent.setup().press(screen.getByRole('button', { name: 'Try again' }));
  expect(mockClothes.retry).toHaveBeenCalled();
  mockClothes.failed = false;
});
