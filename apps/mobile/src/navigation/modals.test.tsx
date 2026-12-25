import { act, screen, userEvent } from '@testing-library/react-native';
import { router, type Href } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import AddRoute from '@/app/add';
import EditRoute from '@/app/edit/[id]';
import RootLayout from '@/app/_layout';
import TabsLayout from '@/app/(tabs)/_layout';
import TodayLayout from '@/app/(tabs)/(today)/_layout';
import WardrobeLayout from '@/app/(tabs)/wardrobe/_layout';

// The screens run in the real navigator here. react-native-screens remounts a modal whose header
// appears or disappears, which once sent every choice of category straight back to the list.

jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
jest.mock('@/camera', () => ({
  GuidedCamera: jest.requireActual('@/wardrobe/add/testMocks').MockCamera,
  GuideOutline: () => null,
}));
jest.mock('garment-cutout', () => ({ isCutoutSupported: () => true, release: async () => {} }));
jest.mock('@/wardrobe/photo/convert', () => ({ toWebp: jest.fn() }));
jest.mock('@/wardrobe/photo/pickPhoto', () => ({ pickPhoto: jest.fn() }));
jest.mock('@/wardrobe/photo/cache', () => ({ clearCaptureCache: () => {} }));
jest.mock('@/wardrobe/storage', () => {
  const { defaultDetails } = jest.requireActual('@oevfits/core/wardrobe/categories');
  const photo = { cutoutPath: 'c', thumbnailPath: 't', originalPath: 'o', width: 900, height: 1200 };
  const garment = { ...defaultDetails('shoes'), id: 'g1', createdAt: 1, updatedAt: 1, photo };
  const { emptyCounts } = jest.requireActual('@oevfits/core/wardrobe/storage/rows');
  return {
    addGarment: jest.fn(), updateGarment: jest.fn(), replacePhoto: jest.fn(),
    resolveUri: (path: string) => `file:///${path}`,
    sweepOrphans: async () => {},
    useGarment: () => ({ garment, loading: false, error: null }),
    useGarments: () => ({ garments: [], loading: false, error: null, retry: () => {} }),
    useGarmentCounts: () => ({ counts: emptyCounts(), total: 0, loading: false, error: null }),
    useCategoryCounts: emptyCounts,
  };
});
jest.mock('@/outfits/storage', () => jest.requireActual('@/outfits/today/testing').storage);
jest.mock('@/ratings/storage', () => jest.requireActual('@/ratings/ui/testing').ratingStorage);
jest.mock('expo-notifications', () => jest.requireActual('@/reminders/testing').notifications);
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
  '(tabs)/history/_layout': () => null, '(tabs)/history/index': () => null,
  '(tabs)/wardrobe/_layout': WardrobeLayout, '(tabs)/wardrobe/index': Empty,
  'rate/[date]': Empty, 'day/[date]': Empty, weather: Empty, add: AddRoute, 'edit/[id]': EditRoute, 'garment/[id]': Empty,
  settings: Empty, 'sign-in': Empty, lock: Empty,
};

/** Opens the screen on top of the wardrobe. As the first screen it would not be a modal. */
async function open(href: Href) {
  await renderRouter(routes, { initialUrl: '/wardrobe' });
  await act(async () => router.push(href));
  return userEvent.setup();
}

it('opens the camera for the chosen category, and goes back to the list', async () => {
  const user = await open('/add');
  await user.press(await screen.findByRole('button', { name: 'T-shirt' }));
  expect(await screen.findByText('camera for tshirt')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Shoes' })).toBeNull();
  await user.press(screen.getByRole('button', { name: 'Close camera' }));
  expect(await screen.findByRole('button', { name: 'Shoes' })).toBeTruthy();
});

it('opens the camera to replace a photo, and keeps the edits', async () => {
  const user = await open('/edit/g1');
  await user.type(await screen.findByLabelText('Name, optional'), 'Runners');
  await user.press(screen.getByRole('button', { name: 'Replace photo' }));
  expect(await screen.findByText('camera for shoes')).toBeTruthy();
  await user.press(screen.getByRole('button', { name: 'Close camera' }));
  expect(await screen.findByDisplayValue('Runners')).toBeTruthy();
});
