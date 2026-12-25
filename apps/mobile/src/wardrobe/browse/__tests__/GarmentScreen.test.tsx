import { garment } from '@oevfits/core/wardrobe/browse/testing/fixtures';
import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { ThemeProvider } from '@/theme';

import { GarmentScreen } from '../GarmentScreen';
import { setFailing, setGarments } from '../testing/mockStorage';

let mockParams: Record<string, string> = {};
const mockRouter = { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), navigate: jest.fn() };
jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
jest.mock('../../storage', () => jest.requireActual('../testing/mockStorage'));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

const shoes = ['a', 'b', 'c'].map((id) => garment(id, { category: 'shoes' }));

async function open(id: string, garments = [...shoes, garment('tee')]) {
  mockParams = { id, category: 'shoes' };
  setGarments(garments);
  await render(<GarmentScreen />, { wrapper: ThemeProvider });
  return userEvent.setup();
}
const title = (id: string) => screen.queryByRole('header', { name: `Garment ${id}` });

async function confirmDelete(user: ReturnType<typeof userEvent.setup>) {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await user.press(screen.getByRole('button', { name: 'Delete garment' }));
  const buttons = alert.mock.lastCall?.[2];
  await act(async () => buttons?.find(({ style }) => style === 'destructive')?.onPress?.());
}

beforeEach(() => jest.clearAllMocks());

test('opens on the tapped garment, within its category', async () => {
  await open('b');
  expect(title('b')).toBeTruthy();
  expect(screen.getByLabelText('Garment b, 2 of 3')).toBeTruthy();
  expect(screen.getByTestId('garment-pager').props.contentOffset.x).toBeGreaterThan(0);
});

test('swiping changes the details', async () => {
  await open('b');
  const pager = screen.getByTestId('garment-pager');
  const width = pager.props.contentOffset.x;
  await fireEvent.scroll(pager, {
    nativeEvent: {
      contentOffset: { x: width * 2, y: 0 },
      contentSize: { width: width * 3, height: 100 },
      layoutMeasurement: { width, height: 100 },
    },
  });
  expect(title('c')).toBeTruthy();
});

test('VoiceOver can step through the garments', async () => {
  await open('b');
  const step = (actionName: string, from: string) =>
    fireEvent(screen.getByLabelText(from), 'accessibilityAction', { nativeEvent: { actionName } });
  await step('next', 'Garment b, 2 of 3');
  expect(title('c')).toBeTruthy();
  expect(screen.getByLabelText('Garment c, 3 of 3').props.accessibilityActions).toEqual([
    { name: 'previous', label: 'Previous garment' },
  ]);
  await step('previous', 'Garment c, 3 of 3');
  expect(title('b')).toBeTruthy();
});

test('laundry keeps the garment on screen', async () => {
  await open('b');
  await fireEvent(screen.getByRole('switch', { name: 'In laundry' }), 'valueChange', true);
  expect(screen.getByLabelText('Garment b, in laundry, 2 of 3')).toBeTruthy();
});

test('deleting moves to the next garment, or the previous one at the end', async () => {
  const user = await open('b');
  await confirmDelete(user);
  expect(title('c')).toBeTruthy();
  await confirmDelete(user);
  expect(title('a')).toBeTruthy();
  expect(mockRouter.back).not.toHaveBeenCalled();
});

test('archiving the last garment goes back to the wardrobe', async () => {
  const user = await open('a', [garment('a', { category: 'shoes' })]);
  await user.press(screen.getByRole('button', { name: 'Archive' }));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

test('says so when the garment does not exist', async () => {
  await open('zzz');
  expect(screen.getByText('This garment is gone')).toBeTruthy();
  expect(mockRouter.back).not.toHaveBeenCalled();
});

test('locks a garment in for Today, and moves the lock to another of the same kind', async () => {
  const { getLocks, unlockAll } = jest.requireActual('@/outfits/lock/store') as typeof import('@/outfits/lock/store');
  unlockAll();
  const user = await open('b');
  await user.press(screen.getByRole('button', { name: 'Lock in' }));
  expect(getLocks()).toEqual([{ id: 'b', slot: 'shoes' }]);
  expect(screen.getByText('Locked in: every outfit on Today wears it.')).toBeTruthy();
  await screen.unmount();

  const again = await open('a');
  await again.press(screen.getByRole('button', { name: 'Lock in' }));
  expect(getLocks()).toEqual([{ id: 'a', slot: 'shoes' }]);
  expect(screen.getByText(/^Locked in .+ instead of .+\.$/)).toBeTruthy();
  await again.press(screen.getByRole('button', { name: 'Unlock' }));
  expect(getLocks()).toEqual([]);
});

test('reads the garment again after it could not be loaded', async () => {
  setFailing(true);
  const user = await open('tee');
  expect(screen.getByText('This garment could not be loaded')).toBeTruthy();
  expect(screen.queryByText('This garment is gone')).toBeNull();
  setFailing(false);
  await user.press(screen.getByRole('button', { name: 'Try again' }));
  expect(title('tee')).toBeTruthy();
});
