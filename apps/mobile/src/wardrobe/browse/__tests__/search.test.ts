import { garment } from '@oevfits/core/outfits/engine/testing';

import { shortDay } from '../GarmentStats';
import { searchGarments } from '../search';

const navy = garment('a', 'hoodie', { name: 'Comfy one', colors: [{ hex: '#1F2A44', share: 1 }] });
const jeans = garment('b', 'pants', { note: 'from the market' });
const all = [navy, jeans];

test('an empty search keeps every garment', () => {
  expect(searchGarments(all, '  ')).toBe(all);
});

test('finds by name, category, note and colour, every word counting', () => {
  expect(searchGarments(all, 'comfy')).toEqual([navy]);
  expect(searchGarments(all, 'Hoodies')).toEqual([navy]);
  expect(searchGarments(all, 'market')).toEqual([jeans]);
  expect(searchGarments(all, 'pants market')).toEqual([jeans]);
  expect(searchGarments(all, 'pants hoodie')).toEqual([]);
});

test('says when a garment was last worn in a few letters', () => {
  expect(shortDay('2026-12-20', '2026-12-20')).toBe('Today');
  expect(shortDay('2026-12-19', '2026-12-20')).toBe('Yesterday');
  expect(shortDay('2026-12-15', '2026-12-20')).toBe('Tue');
  expect(shortDay('2026-11-02', '2026-12-20')).toBe('2 Nov');
});
