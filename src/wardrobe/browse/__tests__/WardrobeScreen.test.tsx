import { render, screen, userEvent } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';

import { recallList } from '../lastList';
import { NO_FILTER } from '../filter';
import { WardrobeScreen } from '../WardrobeScreen';
import { garment } from '../testing/fixtures';
import { setGarments } from '../testing/mockStorage';

const mockNavigate = jest.fn();
jest.mock('../../storage', () => jest.requireActual('../testing/mockStorage'));
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light' },
  impactAsync: async () => {},
}));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

const clothes = [
  garment('tee', { name: 'White tee' }),
  garment('boots', { name: 'Boots', category: 'shoes', seasons: ['winter'], status: 'laundry' }),
  garment('sneakers', { name: 'Sneakers', category: 'shoes', seasons: ['summer'] }),
  garment('coat', { name: 'Old coat', category: 'coat', status: 'archived' }),
];

async function open(garments = clothes) {
  setGarments(garments);
  await render(<WardrobeScreen />, { wrapper: ThemeProvider });
  return userEvent.setup();
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const cell = (name: string) => screen.queryByRole('button', { name });

beforeEach(() => mockNavigate.mockClear());

test('shows what is in use, with laundry in words', async () => {
  await open();
  expect(cell('White tee')).toBeTruthy();
  expect(cell('Boots, in laundry')).toBeTruthy();
  expect(screen.getByText('In laundry')).toBeTruthy();
  expect(cell('Old coat, archived')).toBeNull();
});

test('has chips only for categories with garments', async () => {
  await open();
  expect(button('All, 3 garments')).toBeTruthy();
  expect(button('Shoes, 2 garments')).toBeTruthy();
  expect(button('T-shirts, 1 garment')).toBeTruthy();
  expect(cell('Coats, 0 garments')).toBeNull();
});

test('passes the category to the pager and to adding', async () => {
  const user = await open();
  await user.press(button('Shoes, 2 garments'));
  expect(cell('White tee')).toBeNull();
  await user.press(button('Sneakers'));
  expect(mockNavigate).toHaveBeenLastCalledWith({
    pathname: '/garment/[id]',
    params: { id: 'sneakers', category: 'shoes' },
  });
  expect(recallList({ ...NO_FILTER, category: 'shoes' }, 'sneakers')).toHaveLength(2);
  expect(recallList(NO_FILTER, 'sneakers')).toBeNull();

  await user.press(button('Add garment'));
  expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/add', params: { category: 'shoes' } });
});

test('offers to clear a filter that matches nothing', async () => {
  const user = await open([garment('tee', { name: 'White tee', seasons: ['summer'] })]);
  await user.press(button('Season and status'));
  await user.press(button('Winter'));
  expect(screen.getByText('No matches')).toBeTruthy();
  expect(button('Season and status, 1 active')).toBeTruthy();
  await user.press(button('Clear filter'));
  expect(cell('White tee')).toBeTruthy();
});

test('invites to add the first garment', async () => {
  const user = await open([]);
  expect(screen.getByText('No clothes yet')).toBeTruthy();
  expect(cell('Season and status')).toBeNull();
  await user.press(button('Add garment'));
  expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/add', params: {} });
});

test('leads to the archive when everything is archived', async () => {
  const user = await open([garment('coat', { name: 'Old coat', status: 'archived' })]);
  await user.press(button('Show archived'));
  expect(cell('Old coat, archived')).toBeTruthy();
});
