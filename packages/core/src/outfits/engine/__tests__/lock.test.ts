import { expect, it } from 'vitest';

import { lockClash } from '../lock';
import { suggest } from '../suggest';
import { garment, input, weather } from '../testing';

const wardrobe = [
  garment('tee1', 'tshirt'), garment('tee2', 'tshirt'),
  garment('hoodie', 'hoodie', { warmth: 4 }), garment('parka', 'jacket', { warmth: 5 }),
  garment('jeans', 'pants'), garment('chinos', 'pants'), garment('shorts', 'shorts'),
  garment('sneakers', 'shoes'), garment('boots', 'shoes', { warmth: 4, rainOk: true }),
  garment('cap', 'hat'), garment('beanie', 'beanie'),
];
const ids = (outfit: { items: { garmentId: string }[] }) => outfit.items.map(({ garmentId }) => garmentId);

it('every outfit wears what is locked in, and the rest changes', () => {
  const { outfits } = suggest(input(wardrobe, weather(16, { date: '2026-05-10' }), { locked: ['sneakers'], count: 5 }));
  expect(outfits.length).toBeGreaterThan(1);
  for (const outfit of outfits) expect(ids(outfit)).toContain('sneakers');
  expect(new Set(outfits.map((outfit) => ids(outfit).sort().join(' '))).size).toBe(outfits.length);
});

it('two locks at once', () => {
  const { outfits } = suggest(input(wardrobe, weather(3), { locked: ['jeans', 'boots'], count: 5 }));
  expect(outfits.length).toBeGreaterThan(0);
  for (const outfit of outfits) expect(ids(outfit)).toEqual(expect.arrayContaining(['jeans', 'boots']));
});

it('shorts locked in on a cold day: worn anyway, with the warmest layers there are', () => {
  const day = weather(1);
  expect(lockClash(wardrobe.find(({ id }) => id === 'shorts')!, day)).toBe('light');
  const { outfits } = suggest(input(wardrobe, day, { locked: ['shorts'] }));
  expect(outfits.length).toBeGreaterThan(0);
  for (const outfit of outfits) expect(ids(outfit)).toEqual(expect.arrayContaining(['shorts', 'hoodie', 'parka', 'beanie']));
});

it('a locked jacket is worn on a warm day too', () => {
  const day = weather(26, { date: '2026-07-10' });
  expect(lockClash(wardrobe.find(({ id }) => id === 'parka')!, day)).toBe('warm');
  const { outfits } = suggest(input(wardrobe, day, { locked: ['parka'] }));
  expect(outfits.length).toBeGreaterThan(0);
  for (const outfit of outfits) {
    expect(ids(outfit)).toContain('parka');
    // Everything else stays as light as it can: no hoodie under it, and the lightest shoes and bottoms.
    expect(ids(outfit)).not.toContain('hoodie');
    expect(ids(outfit)).not.toContain('beanie');
  }
});

it('locked shoes stay on a wet day, though others would keep the rain out', () => {
  const day = weather(12, { wet: true });
  expect(lockClash(wardrobe.find(({ id }) => id === 'sneakers')!, day)).toBe('rain');
  for (const outfit of suggest(input(wardrobe, day, { locked: ['sneakers'] })).outfits) expect(ids(outfit)).toContain('sneakers');
});

it('a locked cap is on every outfit, and a beanie in summer too', () => {
  const summer = weather(25, { date: '2026-07-10' });
  for (const outfit of suggest(input(wardrobe, summer, { locked: ['cap'] })).outfits) expect(ids(outfit)).toContain('cap');
  const beanie = suggest(input(wardrobe, summer, { locked: ['beanie'] }));
  expect(beanie.outfits.length).toBeGreaterThan(0);
  for (const outfit of beanie.outfits) expect(ids(outfit)).toContain('beanie');
});

it('a lock on something in the laundry is left out until it is back', () => {
  const away = wardrobe.map((g) => (g.id === 'sneakers' ? { ...g, status: 'laundry' as const } : g));
  const { outfits } = suggest(input(away, weather(16, { date: '2026-05-10' }), { locked: ['sneakers'] }));
  expect(outfits.length).toBeGreaterThan(0);
  for (const outfit of outfits) expect(ids(outfit)).not.toContain('sneakers');
});

it('says nothing when the locked garment suits the day', () => {
  const day = weather(16, { date: '2026-05-10' });
  expect(lockClash(wardrobe.find(({ id }) => id === 'sneakers')!, day)).toBeNull();
  expect(lockClash(wardrobe.find(({ id }) => id === 'tee1')!, weather(-5))).toBeNull();
});
