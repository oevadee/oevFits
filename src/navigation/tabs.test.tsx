import { act, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import RootLayout from '@/app/_layout';
import TabsLayout from '@/app/(tabs)/_layout';
import TodayLayout from '@/app/(tabs)/(today)/_layout';
import Today from '@/app/(tabs)/(today)/index';
import WardrobeLayout from '@/app/(tabs)/wardrobe/_layout';
import Wardrobe from '@/app/(tabs)/wardrobe/index';
import AddRoute from '@/app/add';
import WeatherRoute from '@/app/weather';
import { resetOutfits, stored } from '@/outfits/today/testing';
import { setManualWeather } from '@/weather';

// The real navigator with the real screens; only the phone and the database are stand-ins.

jest.mock('@/camera', () => ({
  GuidedCamera: jest.requireActual('@/wardrobe/add/testMocks').MockCamera,
  GuideOutline: () => null,
}));
jest.mock('garment-cutout', () => ({ isCutoutSupported: () => true, release: async () => {} }));
jest.mock('@/lab/convert', () => ({ toWebp: jest.fn() }));
jest.mock('@/lab/capture/pickPhoto', () => ({ pickPhoto: jest.fn() }));
jest.mock('@/lab/storage', () => ({
  clearCaptureCache: () => {}, recordLaunch: async () => {}, useLabItems: () => ({ items: [] }),
}));
jest.mock('@/wardrobe/storage', () => {
  const { garment } = jest.requireActual('@/outfits/engine/testing');
  const garments = ['tshirt', 'hoodie', 'jacket', 'pants', 'shoes'].map((category) => garment(category, category));
  const { emptyCounts } = jest.requireActual('@/wardrobe/storage/rows');
  return {
    addGarment: jest.fn(),
    resolveUri: (path: string) => `file:///${path}`,
    sweepOrphans: async () => {},
    useGarments: () => ({ garments, loading: false, error: null }),
    useCategoryCounts: emptyCounts,
  };
});
jest.mock('@/outfits/storage', () => jest.requireActual('@/outfits/today/testing').storage);
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {}, NotificationFeedbackType: {}, impactAsync: async () => {}, notificationAsync: async () => {},
}));
jest.mock('expo-location', () => ({}));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: async () => {}, hide: () => {} }));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));

const routes = {
  _layout: RootLayout, '(tabs)/_layout': TabsLayout,
  '(tabs)/(today)/_layout': TodayLayout, '(tabs)/(today)/index': Today,
  '(tabs)/wardrobe/_layout': WardrobeLayout, '(tabs)/wardrobe/index': Wardrobe,
  add: AddRoute, weather: WeatherRoute, 'garment/[id]': () => null, 'edit/[id]': () => null,
  settings: () => null, 'lab/index': () => null, 'lab/capture': () => null, 'lab/item/[id]': () => null,
};

beforeEach(() => resetOutfits());

async function start() {
  await renderRouter(routes, { initialUrl: '/' });
  return userEvent.setup();
}

it('opens on Today, and chooses an outfit after saying how it feels outside', async () => {
  const user = await start();
  expect(await screen.findByText('How does it feel outside?')).toBeTruthy();
  await user.press(screen.getByRole('button', { name: 'Cold, about 4 degrees' }));
  await user.press(await screen.findByRole('button', { name: 'Wear this' }));
  expect(await screen.findByText('Today\u2019s outfit')).toBeTruthy();
  expect(stored().filter(({ outcome }) => outcome === 'chosen')).toHaveLength(1);
  await user.press(screen.getByRole('button', { name: 'Change' }));
  expect(await screen.findByRole('button', { name: 'Wear this' })).toBeTruthy();
});

it('opens a garment and the weather above the tabs, and comes back', async () => {
  setManualWeather('cold');
  const user = await start();
  // Both tabs are mounted, and the wardrobe has a hoodie too.
  const garments = await screen.findAllByHintText('Opens this garment');
  await user.press(garments.find(({ props }) => props.accessibilityLabel === 'Hoodie')!);
  expect(screen).toHavePathname('/garment/hoodie');
  await act(async () => router.back());
  expect(screen).toHavePathname('/');
  await user.press(screen.getByRole('button', { name: /^Feels like/ }));
  expect(screen).toHavePathname('/weather');
});

it('switches tabs, and adding a garment from the wardrobe still opens the camera', async () => {
  const user = await start();
  await act(async () => router.navigate('/wardrobe'));
  expect(screen).toHavePathname('/wardrobe');
  await user.press(screen.getByRole('button', { name: 'Add garment' }));
  expect(screen).toHavePathname('/add');
  await user.press(await screen.findByRole('button', { name: 'Shoes' }));
  expect(await screen.findByText('camera for shoes')).toBeTruthy();
  await user.press(screen.getByRole('button', { name: 'Close camera' }));
  await user.press(await screen.findByRole('button', { name: 'Close' }));
  expect(screen).toHavePathname('/wardrobe');
  await act(async () => router.navigate('/'));
  expect(screen).toHavePathname('/');
});
