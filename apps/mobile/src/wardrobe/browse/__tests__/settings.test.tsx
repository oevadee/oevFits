import { render, screen, userEvent } from '@testing-library/react-native';

import Settings from '@/app/settings';
import { ThemeProvider } from '@/theme';

const mockExport = jest.fn();
const mockShare = jest.fn(async () => {});
const mockMissing = jest.fn(async () => 2);
const mockRecount = jest.fn();
jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: jest.fn() }) }));
jest.mock('expo-sharing', () => ({ shareAsync: () => mockShare() }));
jest.mock('@/wardrobe/storage', () => ({
  exportBackup: () => mockExport(),
  getMissingPhotoCount: () => mockMissing(),
  useGarmentCounts: () => ({ counts: jest.requireActual('@oevfits/core/wardrobe/storage/rows').emptyCounts(), total: 2, loading: false, error: null, retry: () => mockRecount() }),
  useCategoryCounts: jest.requireActual('@oevfits/core/wardrobe/storage/rows').emptyCounts,
}));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
jest.mock('@/outfits/storage', () => jest.requireActual('@/outfits/today/testing').storage);
jest.mock('@/taste/load', () => jest.requireActual('@/taste/testing').load);
jest.mock('expo-notifications', () => jest.requireActual('@/reminders/testing').notifications);
jest.mock('@react-native-community/datetimepicker', () => 'DateTimePicker');
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

async function exportWith(result: () => Promise<unknown>) {
  mockExport.mockImplementation(result);
  await render(<Settings />, { wrapper: ThemeProvider });
  await userEvent.setup().press(screen.getByRole('button', { name: 'Export backup' }));
}
const backup = { uri: 'file:///b.zip', bytes: 5_000_000, garments: 2, missingPhotos: 0 };

beforeEach(() => jest.clearAllMocks());

test('counts garments and missing photos', async () => {
  await exportWith(async () => backup);
  expect(screen.getByLabelText('Garments: 2')).toBeTruthy();
  expect(screen.getByLabelText('Missing photos: 2')).toBeTruthy();
  expect(screen.queryByText(/lab/i)).toBeNull();
});

test('shares the backup, with a warning only when photos are missing', async () => {
  await exportWith(async () => backup);
  expect(mockShare).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Backup ready: 2 garments, 5.0 MB.')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  await screen.unmount();
  await exportWith(async () => ({ ...backup, missingPhotos: 4 }));
  expect(screen.getByRole('alert')).toHaveTextContent(/4 photos are missing/);
});

test('says when the backup failed', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  await exportWith(async () => Promise.reject(new Error('disk full')));
  expect(screen.getByRole('alert')).toHaveTextContent(/was not exported/);
  expect(mockShare).not.toHaveBeenCalled();
  log.mockRestore();
});

test('checks the saved data again after it could not be read', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  mockMissing.mockRejectedValueOnce(new Error('disk'));
  await render(<Settings />, { wrapper: ThemeProvider });
  expect(await screen.findByText('Your saved data could not be read.')).toBeTruthy();
  await userEvent.setup().press(screen.getByRole('button', { name: 'Check your data again' }));
  expect(await screen.findByLabelText('Missing photos: 2')).toBeTruthy();
  expect(mockRecount).toHaveBeenCalled();
  log.mockRestore();
});
