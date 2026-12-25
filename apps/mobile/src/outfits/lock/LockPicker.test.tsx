import { garment } from '@oevfits/core/wardrobe/browse/testing/fixtures';
import { render, screen, userEvent } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';
import { setFailing, setGarments } from '@/wardrobe/browse/testing/mockStorage';

import { LockPicker } from './LockPicker';
import { getLocks, lockIn, unlockAll } from './store';

const mockRouter = { canGoBack: () => true, back: jest.fn() };
jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
jest.mock('@/wardrobe/storage', () => jest.requireActual('@/wardrobe/browse/testing/mockStorage'));
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

beforeEach(() => {
  unlockAll();
  mockRouter.back.mockClear();
});

test('shows what can be worn by category, and a tap locks it in and goes back', async () => {
  setGarments([
    garment('white', { category: 'shoes', name: 'White' }),
    garment('boots', { category: 'shoes', name: 'Boots', status: 'laundry' }),
    garment('tee', { category: 'tshirt', name: 'Tee' }),
  ]);
  await render(<LockPicker />, { wrapper: ThemeProvider });
  expect(await screen.findByRole('header', { name: 'Shoes' })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'T-shirts' })).toBeTruthy();
  // What is in the laundry cannot be worn today.
  expect(screen.queryByRole('button', { name: /^Boots/ })).toBeNull();
  await userEvent.setup().press(screen.getByRole('button', { name: /^White/ }));
  expect(getLocks()).toEqual([{ id: 'white', slot: 'shoes' }]);
  expect(mockRouter.back).toHaveBeenCalled();
});

test('a tap on what is locked already keeps the lock', async () => {
  const white = garment('white', { category: 'shoes', name: 'White' });
  setGarments([white]);
  lockIn(white);
  await render(<LockPicker />, { wrapper: ThemeProvider });
  await userEvent.setup().press(await screen.findByRole('button', { name: /^White/ }));
  expect(getLocks()).toEqual([{ id: 'white', slot: 'shoes' }]);
});

test('reads the clothes again after they could not be loaded', async () => {
  setFailing(true);
  setGarments([garment('white', { category: 'shoes', name: 'White' })]);
  await render(<LockPicker />, { wrapper: ThemeProvider });
  expect(screen.getByText('Your clothes could not be loaded')).toBeTruthy();
  setFailing(false);
  await userEvent.setup().press(screen.getByRole('button', { name: 'Try again' }));
  expect(screen.getByRole('button', { name: /^White/ })).toBeTruthy();
});
