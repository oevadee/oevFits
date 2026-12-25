import { CATEGORIES } from '@oevfits/core/wardrobe/types';

import {
  CLASSIC, categoriesFrom, enabledCategories, getChosenCategories, PRESETS, resetCategories, setCategories, toggleCategory,
} from './categories';
import { needsOnboarding } from './onboarding';

const mockValues = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockValues.get(key) ?? null,
    setItemSync: (key: string, value: string) => void mockValues.set(key, value),
  },
}));

beforeEach(() => {
  mockValues.clear();
  resetCategories();
});

it('an account that never chose keeps the classic categories and whatever holds clothes', () => {
  expect(enabledCategories(null)).toEqual(CLASSIC);
  expect(enabledCategories(null, ['dress'])).toEqual([...CLASSIC.slice(0, 5), 'dress', ...CLASSIC.slice(5)]);
  expect(enabledCategories(['skirt'], ['dress'])).toEqual(['skirt']);
});

it('switching one off starts from what is in use, and is remembered', () => {
  toggleCategory('hat', false, ['dress']);
  expect(getChosenCategories()).toEqual(enabledCategories(null, ['dress']).filter((category) => category !== 'hat'));
  toggleCategory('handbag', true);
  resetCategories();
  expect(getChosenCategories()).toContain('handbag');
  expect(getChosenCategories()).not.toContain('hat');
});

it('reads only categories it knows, in the wardrobe order', () => {
  expect(categoriesFrom(['heels', 'kimono', 'top', 'top', 3])).toEqual(['top', 'heels']);
  expect(categoriesFrom(null)).toBeNull();
  setCategories(PRESETS.womenswear);
  expect(getChosenCategories()).toEqual(CATEGORIES.filter((category) => PRESETS.womenswear.includes(category as never)));
});

it('every preset can make an outfit', () => {
  for (const preset of Object.values(PRESETS)) {
    expect(preset.some((category) => ['tshirt', 'top'].includes(category))).toBe(true);
    expect(preset.some((category) => ['pants', 'skirt'].includes(category))).toBe(true);
    expect(preset).toContain('shoes');
  }
});

it('onboards a new, synced account with no clothes, and nobody else', () => {
  const sync = { configured: true, email: 'a@b.c', lastSyncedAt: 1 };
  expect(needsOnboarding({ sync, chosen: null, garments: 0 })).toBe(true);
  expect(needsOnboarding({ sync, chosen: [], garments: 0 })).toBe(false);
  expect(needsOnboarding({ sync, chosen: null, garments: 3 })).toBe(false);
  expect(needsOnboarding({ sync, chosen: null, garments: null })).toBe(false);
  expect(needsOnboarding({ sync: { ...sync, lastSyncedAt: null }, chosen: null, garments: 0 })).toBe(false);
  expect(needsOnboarding({ sync: { ...sync, email: null }, chosen: null, garments: 0 })).toBe(false);
  expect(needsOnboarding({ sync: { ...sync, configured: false }, chosen: null, garments: 0 })).toBe(false);
});
