import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { garment } from '@/outfits/engine/testing';
import { ThemeProvider } from '@/theme';
import type { DayWeather } from '@/weather/types';

import { ShareCard } from './ShareCard';
import { useShareOutfit, type ShareOutfit } from './useShareOutfit';
import { cardDate, cardWeather } from './words';

const mockCapture = jest.fn(async (..._args: unknown[]) => '/tmp/card.jpg');
const mockRelease = jest.fn();
const mockShare = jest.fn(async (..._args: unknown[]) => {});
jest.mock('react-native-view-shot', () => ({
  captureRef: (...args: unknown[]) => mockCapture(...args),
  releaseCapture: (uri: string) => mockRelease(uri),
}));
jest.mock('expo-sharing', () => ({ shareAsync: (...args: unknown[]) => mockShare(...args) }));
jest.mock('@/wardrobe/storage', () => ({ resolveUri: (path: string) => `file:///documents/${path}` }));
// expo-image never loads anything under Jest, so the test says when each picture is in.
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: (props: object) => <View testID="picture" {...props} /> };
});
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));

const weather: DayWeather = {
  date: '2026-12-18', feelsDay: 3.4, feelsHigh: 5, feelsLow: 1, rainChance: 10, rainMm: 0,
  wet: false, code: 1, source: 'forecast', fetchedAt: 0,
};
const outfit = [garment('tee', 'tshirt'), garment('jeans', 'pants'), garment('runners', 'shoes')];

const images = () => screen.getAllByTestId('picture', { includeHiddenElements: true });
const loadAll = async () => {
  for (const image of images()) await act(async () => fireEvent(image, 'load', {}));
};

beforeEach(() => {
  mockCapture.mockClear();
  mockRelease.mockClear();
  mockShare.mockClear();
});

test('the date never says Today, and has the year only when it is another one', () => {
  expect(cardDate('2026-12-18', '2026-12-18')).toBe('Friday, 18 December');
  expect(cardDate('2025-12-31', '2026-01-02')).toBe('Wednesday, 31 December 2025');
});

test('the weather reads as on Today, or not at all', () => {
  expect(cardWeather(weather)).toBe('Feels like 3° \u00B7 Dry');
  expect(cardWeather(null)).toBeNull();
});

test('the card is ready only once the backdrop and every garment have loaded or failed', async () => {
  const onReady = jest.fn();
  await render(<ShareCard garments={outfit} date="Friday, 18 December" weather="Feels like 3°" onReady={onReady} />, {
    wrapper: ThemeProvider,
  });
  const hidden = { includeHiddenElements: true };
  expect(screen.getByText('Friday, 18 December', hidden)).toBeTruthy();
  expect(screen.getByText('oevFits', hidden)).toBeTruthy();
  const [backdrop, ...pieces] = images();
  // The usual grey tile becomes a scene, and every garment is there.
  expect(pieces).toHaveLength(outfit.length);
  await act(async () => fireEvent(backdrop!, 'load', {}));
  await act(async () => fireEvent(pieces[0]!, 'error', {}));
  // Twice is still once.
  await act(async () => fireEvent(pieces[0]!, 'load', {}));
  await act(async () => fireEvent(pieces[1]!, 'load', {}));
  expect(onReady).not.toHaveBeenCalled();
  await act(async () => fireEvent(pieces[2]!, 'load', {}));
  expect(onReady).toHaveBeenCalledTimes(1);
});

function Sharer({ outfit: shared }: { outfit: ShareOutfit }) {
  const { share, sharing, card } = useShareOutfit();
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => share(shared)}>
        <Text>{sharing ? 'Sharing' : 'Share'}</Text>
      </Pressable>
      {card}
    </>
  );
}

test('shares a 1080 by 1920 picture, then lets it go', async () => {
  await render(
    <Sharer outfit={{ garments: outfit, date: 'Friday, 18 December', weather: null, title: 'Today\u2019s outfit' }} />,
    { wrapper: ThemeProvider },
  );
  await userEvent.setup().press(screen.getByRole('button', { name: 'Share' }));
  expect(screen.getByText('Sharing')).toBeTruthy();
  expect(mockCapture).not.toHaveBeenCalled();
  await loadAll();
  await waitFor(() => expect(mockShare).toHaveBeenCalledTimes(1));
  const [, options] = mockCapture.mock.calls[0] as [unknown, { width: number; height: number; format: string }];
  // Points, at the scale of the phone.
  expect(options.width / options.height).toBeCloseTo(1080 / 1920);
  expect(options.format).toBe('jpg');
  expect(mockShare.mock.calls[0]![0]).toBe('file:///tmp/card.jpg');
  expect(mockShare.mock.calls[0]![1]).toMatchObject({ mimeType: 'image/jpeg', dialogTitle: 'Today\u2019s outfit' });
  await waitFor(() => expect(screen.getByText('Share')).toBeTruthy());
  expect(mockRelease).toHaveBeenCalledWith('/tmp/card.jpg');
  expect(screen.queryByText('oevFits', { includeHiddenElements: true })).toBeNull();
});
