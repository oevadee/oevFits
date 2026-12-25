import { garment } from '@oevfits/core/outfits/engine/testing';

import { loadLearned } from './load';

const mockDays = jest.fn();
const mockGarments = jest.fn();
const mockListeners = new Set<() => void>();
const mockSubscribe = (listener: () => void) => mockListeners.add(listener);
jest.mock('@/outfits/storage', () => ({ subscribeOutfits: (listener: () => void) => mockSubscribe(listener) }));
jest.mock('@/ratings/storage', () => ({
  listRatedDays: () => mockDays(), subscribeRatings: (listener: () => void) => mockSubscribe(listener),
}));
jest.mock('@/wardrobe/storage', () => ({
  listGarments: (filter: object) => mockGarments(filter), subscribe: (listener: () => void) => mockSubscribe(listener),
}));

/** What a save does: tells every subscriber. */
const change = () => mockListeners.forEach((listener) => listener());

const nothing = { taste: {}, pairs: {}, warmthOffset: 0 };
const day = {
  wearId: 'w', date: '2026-12-16', complete: true, weather: null,
  outfit: { items: [{ slot: 'mid', garmentId: 'hoodie' }] },
  rating: { id: 'r', createdAt: 1, updatedAt: 1, look: 5, feel: 5, comfort: 5, warmth: 'right', note: '' },
};

beforeEach(() => {
  change();
  mockDays.mockReset();
  mockGarments.mockReset();
});

it('learns from all ratings, also about clothes that are away now', async () => {
  mockDays.mockResolvedValue([day]);
  mockGarments.mockResolvedValue([garment('hoodie', 'hoodie', { status: 'archived' })]);
  expect((await loadLearned()).taste.hoodie).toBeGreaterThan(0.6);
  expect(mockGarments).toHaveBeenCalledWith({ statuses: ['available', 'laundry', 'archived'] });
  mockDays.mockResolvedValue([]);
  change();
  expect(await loadLearned()).toEqual(nothing);
});

it('reads again only after a change to ratings, outfits or clothes', async () => {
  mockDays.mockResolvedValue([day]);
  mockGarments.mockResolvedValue([garment('hoodie', 'hoodie')]);
  const [first, same] = await Promise.all([loadLearned(), loadLearned()]);
  expect(same).toBe(first);
  expect(await loadLearned()).toBe(first);
  expect(mockDays).toHaveBeenCalledTimes(1);
  expect(mockListeners.size).toBe(3);
  change();
  expect(await loadLearned()).not.toBe(first);
  expect(mockDays).toHaveBeenCalledTimes(2);
});

it('gives what is new to those who asked before a change', async () => {
  let finish!: (days: unknown[]) => void;
  mockDays.mockReturnValueOnce(new Promise((resolve) => (finish = resolve))).mockResolvedValue([]);
  mockGarments.mockResolvedValue([garment('hoodie', 'hoodie')]);
  const old = loadLearned();
  change();
  finish([day]);
  expect(await old).toEqual(nothing);
  expect(mockDays).toHaveBeenCalledTimes(2);
});

it('never throws, and tries again after an error', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockDays.mockRejectedValue(new Error('disk'));
  expect(await loadLearned()).toEqual(nothing);
  mockDays.mockResolvedValue([{}]);
  mockGarments.mockResolvedValue([garment('hoodie', 'hoodie')]);
  expect(await loadLearned()).toEqual(nothing);
  expect(warn).toHaveBeenCalledTimes(2);
  mockDays.mockResolvedValue([day]);
  expect((await loadLearned()).taste.hoodie).toBeGreaterThan(0.6);
});
