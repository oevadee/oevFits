import { garment } from '@oevfits/core/wardrobe/browse/testing/fixtures';
import { act, render, screen, userEvent } from '@testing-library/react-native';

import { resetSync, setSync, sync } from '@/sync/ui/testing';
import { ThemeProvider } from '@/theme';

import { GarmentPager } from '../GarmentPager';
import { setGarments } from '../testing/mockStorage';
import { WardrobeScreen } from '../WardrobeScreen';

// What the wardrobe shows while it comes from the cloud.

const mockNavigate = jest.fn();
const mockMissing = new Set<string>();
const mockLook = jest.fn();
jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
jest.mock('@/db/files', () => ({
  countMissing: ([path]: string[]) => {
    mockLook(path);
    return mockMissing.has(path!) ? 1 : 0;
  },
}));
jest.mock('../../storage', () => jest.requireActual('../testing/mockStorage'));
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
  impactAsync: async () => {},
  selectionAsync: async () => {},
  notificationAsync: async () => {},
}));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

const me = { email: 'me@example.com' };
const signIn = () => screen.queryByRole('button', { name: 'Already have a wardrobe? Sign in' });

async function open(status: Parameters<typeof resetSync>[0], garments = [] as ReturnType<typeof garment>[]) {
  resetSync(status);
  setGarments(garments);
  await render(<WardrobeScreen />, { wrapper: ThemeProvider });
  return userEvent.setup();
}

beforeEach(() => mockMissing.clear());

test('an empty wardrobe offers to sign in, only when that is possible and needed', async () => {
  const user = await open({});
  await user.press(signIn()!);
  expect(mockNavigate).toHaveBeenCalledWith('/sign-in');
  await act(async () => setSync({ configured: false }));
  expect(signIn()).toBeNull();
  await act(async () => setSync({ configured: true, ...me, lastSyncedAt: 1 }));
  expect(signIn()).toBeNull();
  expect(screen.getByText('No clothes yet')).toBeTruthy();
});

test('a wardrobe with clothes does not mention signing in', async () => {
  await open({}, [garment('a')]);
  expect(signIn()).toBeNull();
});

test('a new phone says that the wardrobe is coming, and what stops it', async () => {
  const user = await open({ ...me, running: true });
  expect(screen.getByText('Getting your wardrobe…')).toBeTruthy();
  expect(screen.queryByText('No clothes yet')).toBeNull();
  await act(async () => setSync({ running: false, problem: 'offline' }));
  expect(screen.getByText(/once you are online/)).toBeTruthy();
  await user.press(screen.getByRole('button', { name: 'Sync now' }));
  expect(sync.syncNow).toHaveBeenCalledTimes(1);
  await act(async () => setGarments([garment('b')]));
  expect(screen.getByRole('button', { name: 'Garment b' })).toBeTruthy();
});

test('a photo on its way has a placeholder until it arrives', async () => {
  const item = garment('c');
  mockMissing.add(item.photo.thumbnailPath);
  await open({ ...me, downloading: 2 }, [item, garment('d')]);
  expect(screen.getByRole('button', { name: 'Garment c, photo on its way' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Garment d' })).toBeTruthy();
  mockMissing.clear();
  await act(async () => setSync({ downloading: 1 }));
  expect(screen.getByRole('button', { name: 'Garment c' })).toBeTruthy();
  mockLook.mockClear();
  await act(async () => setSync({ downloading: 0 }));
  // A photo that is here is never looked for again.
  expect(mockLook).not.toHaveBeenCalled();
});

test('the detail view says so too, and tells a lost photo from a late one', async () => {
  const item = garment('e');
  mockMissing.add(item.photo.cutoutPath);
  resetSync({ ...me, downloading: 1 });
  await render(<GarmentPager pages={[item]} index={0} width={300} onShow={() => {}} />, { wrapper: ThemeProvider });
  const hidden = { includeHiddenElements: true };
  expect(screen.getByText('Photo on its way', hidden)).toBeTruthy();
  await act(async () => setSync({ downloading: 0 }));
  expect(screen.getByText('Photo missing', hidden)).toBeTruthy();
  mockMissing.clear();
  await act(async () => setSync({ running: true }));
  expect(screen.queryByText(/^Photo/, hidden)).toBeNull();
});

test('nothing is looked for without cloud settings', async () => {
  mockLook.mockClear();
  await open({ configured: false }, [garment('f')]);
  expect(mockLook).not.toHaveBeenCalled();
});
