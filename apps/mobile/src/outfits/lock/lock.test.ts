import { garment } from '@oevfits/core/outfits/engine/testing';

import { getLocks, lockIn, resetLocks, unlock, unlockAll } from './store';
import { toggleLock } from './words';

const mockValues = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockValues.get(key) ?? null,
    setItemSync: (key: string, value: string) => void mockValues.set(key, value),
  },
}));

const white = garment('white', 'shoes', { name: 'White sneakers' });
const boots = garment('boots', 'shoes', { name: 'Boots' });
const jeans = garment('jeans', 'pants', { name: 'Jeans' });
const tee = garment('tee', 'top', { name: 'Striped top' });
const dress = garment('dress', 'dress', { name: 'Red dress' });
const byId = new Map([white, boots, jeans, tee, dress].map((g) => [g.id, g]));

beforeEach(() => {
  mockValues.clear();
  resetLocks();
});

it('keeps one lock per slot: a new pair of shoes takes the place of the old one', () => {
  expect(lockIn(white)).toEqual([]);
  lockIn(jeans);
  expect(lockIn(boots)).toEqual([{ id: 'white', slot: 'shoes' }]);
  expect(getLocks()).toEqual([{ id: 'jeans', slot: 'bottom' }, { id: 'boots', slot: 'shoes' }]);
});

it('says when the lock moved, and unlocks what is locked already', () => {
  expect(toggleLock(white, getLocks(), byId)).toBeNull();
  expect(toggleLock(boots, getLocks(), byId)).toBe('Locked in the Boots instead of the White sneakers.');
  expect(toggleLock(boots, getLocks(), byId)).toBeNull();
  expect(getLocks()).toEqual([]);
});

it('a dress takes the place of a locked top and bottom, and the other way round', () => {
  lockIn(tee);
  lockIn(white);
  expect(toggleLock(dress, getLocks(), byId)).toBe('Locked in the Red dress instead of the Striped top.');
  expect(getLocks()).toEqual([{ id: 'white', slot: 'shoes' }, { id: 'dress', slot: 'dress' }]);
  expect(lockIn(jeans)).toEqual([{ id: 'dress', slot: 'dress' }]);
  lockIn(tee);
  expect(lockIn(dress)).toEqual([{ id: 'jeans', slot: 'bottom' }, { id: 'tee', slot: 'base' }]);
  expect(getLocks().map(({ id }) => id)).toEqual(['white', 'dress']);
});

it('is remembered, and can be cleared at once', () => {
  lockIn(white);
  lockIn(jeans);
  resetLocks();
  expect(getLocks().map(({ id }) => id)).toEqual(['white', 'jeans']);
  unlock('white');
  expect(getLocks().map(({ id }) => id)).toEqual(['jeans']);
  unlockAll();
  expect(getLocks()).toEqual([]);
});

it('ignores a saved value it cannot read', () => {
  mockValues.set('today.locked', '{oops');
  expect(getLocks()).toEqual([]);
  mockValues.set('today.locked', JSON.stringify([{ id: 'a', slot: 'shoes' }, 5, { id: 1 }]));
  resetLocks();
  expect(getLocks()).toEqual([{ id: 'a', slot: 'shoes' }]);
});
