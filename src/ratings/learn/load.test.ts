import { garment } from '@/outfits/engine/testing';

import { loadLearned } from './load';

const mockDays = jest.fn();
const mockGarments = jest.fn();
jest.mock('@/ratings/storage', () => ({ listRatedDays: () => mockDays() }));
jest.mock('@/wardrobe/storage', () => ({ listGarments: (filter: object) => mockGarments(filter) }));

const nothing = { taste: {}, pairs: {}, warmthOffset: 0 };
const day = {
  wearId: 'w', date: '2026-12-16', complete: true, weather: null,
  outfit: { items: [{ slot: 'mid', garmentId: 'hoodie' }] },
  rating: { id: 'r', createdAt: 1, updatedAt: 1, look: 5, feel: 5, comfort: 5, warmth: 'right', note: '' },
};

it('learns from all ratings, also about clothes that are away now', async () => {
  mockDays.mockResolvedValue([day]);
  mockGarments.mockResolvedValue([garment('hoodie', 'hoodie', { status: 'archived' })]);
  expect((await loadLearned()).taste.hoodie).toBeGreaterThan(0.6);
  expect(mockGarments).toHaveBeenCalledWith({ statuses: ['available', 'laundry', 'archived'] });
  mockDays.mockResolvedValue([]);
  expect(await loadLearned()).toEqual(nothing);
});

it('never throws', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockDays.mockRejectedValue(new Error('disk'));
  expect(await loadLearned()).toEqual(nothing);
  mockDays.mockResolvedValue([{}]);
  mockGarments.mockResolvedValue([garment('hoodie', 'hoodie')]);
  expect(await loadLearned()).toEqual(nothing);
  expect(warn).toHaveBeenCalledTimes(2);
});
