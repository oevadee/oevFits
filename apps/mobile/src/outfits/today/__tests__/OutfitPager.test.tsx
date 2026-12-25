import { garment } from '@oevfits/core/outfits/engine/testing';
import type { DayOutfit } from '@oevfits/core/outfits/types';
import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { ThemeProvider } from '@/theme';

import { OutfitPager } from '../OutfitPager';

jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
  impactAsync: async () => {},
  selectionAsync: async () => {},
  notificationAsync: async () => {},
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('@/wardrobe/storage', () => ({ resolveUri: (path: string) => `file:///documents/${path}` }));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));

const tee = garment('tee', 'tshirt', { name: 'Tee' });
const outfit = (id: string): DayOutfit => ({
  id, date: '2026-12-18', outcome: 'shown', score: 0.5, rare: false,
  breakdown: { warmth: 0, taste: 0, colour: 0, freshness: 0, pattern: 0 },
  items: [{ slot: 'base', garmentId: tee.id }],
});
const { width } = Dimensions.get('window');
afterEach(() => jest.restoreAllMocks());

const position = () => screen.getByLabelText('Outfit').props.accessibilityValue.text as string;

function pager(outfits: DayOutfit[], onMore: () => Promise<string[] | null>) {
  return (
    <OutfitPager
      outfits={outfits} garmentsOf={() => [tee]} sentenceOf={() => null} width={width} tileHeight={300} busy={false}
      onOpen={() => {}} onWear={() => {}} onReject={() => {}} onMore={onMore}
    />
  );
}

test('"Show others" that fails leaves the pager as it was, not waiting for a new set', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  const onMore = jest.fn().mockRejectedValue(new Error('offline'));
  const all = [outfit('a'), outfit('b'), outfit('c')];
  const { rerender } = await render(pager(all, onMore), { wrapper: ThemeProvider });
  await fireEvent(screen.getByTestId('outfit-pager'), 'momentumScrollEnd', {
    nativeEvent: { contentOffset: { x: 2 * width, y: 0 } },
  });
  expect(position()).toBe('3 of 3');
  await userEvent.setup().press(screen.getByRole('button', { name: 'Show others' }));
  expect(onMore).toHaveBeenCalledTimes(1);
  expect(error).toHaveBeenCalledWith('Could not bring other outfits', expect.any(Error));
  // The outfit on screen goes: the one before it takes its place, not the first page.
  await rerender(pager(all.slice(0, 2), onMore));
  expect(position()).toBe('2 of 2');
});
