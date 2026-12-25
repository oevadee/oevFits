import { dayNumber } from '@oevfits/core/outfits/engine';
import { garment, weather } from '@oevfits/core/outfits/engine/testing';
import { colourName, phrase, spokenName } from '@oevfits/core/outfits/today/names';
import type { Garment } from '@oevfits/core/wardrobe/types';

import { layOut, touchAreas } from '../layout';
import { reason } from '../reason';

const grey = [{ hex: '#8A8A8C', share: 1 }];
const hoodie = garment('hoodie', 'hoodie', { colors: grey });
const outfit = [
  garment('jacket', 'jacket'), hoodie, garment('tee', 'tshirt'), garment('jeans', 'pants'),
  garment('shoes', 'shoes', { colors: [{ hex: '#111111', share: 1 }] }),
];
const breakdown = { warmth: 1, taste: 0.6, colour: 0.9, freshness: 1, pattern: 1 };
const ago = (days: number, garmentIds: string[]) => ({
  date: new Date(Date.UTC(2026, 11, 17 - days)).toISOString().slice(0, 10), garmentIds,
});
const say = (garments: Garment[], feels: number, options: {
  worn?: ReturnType<typeof ago>[]; wet?: boolean; rare?: boolean; colour?: number; tooLight?: boolean; warmthOffset?: number;
  /** 0 for the most notable reason, 1 for the next one. */
  choice?: 0 | 1;
} = {}) =>
  reason({
    plan: { breakdown: { ...breakdown, colour: options.colour ?? 0.9 }, rare: options.rare ?? false },
    garments, weather: weather(feels, { wet: options.wet ?? false }),
    history: { worn: options.worn ?? [], passed: [], rejected: [] }, tooLight: options.tooLight ?? false,
    warmthOffset: options.warmthOffset ?? 0,
    position: (dayNumber('2026-12-17') % 2) + (options.choice ?? 0),
  });

test('says how the outfit fits the day, and one thing more', () => {
  const worn = [ago(12, ['hoodie', 'shoes']), ago(8, ['tee'])];
  expect(say(outfit, 5, { worn })).toBe(
    'Warm enough for 5 degrees, and you have not worn the grey hoodie for 12 days.',
  );
  // The next day, or on the next page, another reason or none.
  expect(say(outfit, 5, { worn, colour: 1, choice: 1 })).toBe(
    'Warm enough for 5 degrees, and the colours go well together.',
  );
  expect(say(outfit, 5, { worn: [ago(1, ['tee']), ago(12, ['hoodie'])], choice: 1 })).toBe('Warm enough for 5 degrees.');
  expect(say(outfit, 5, { worn: [ago(3, ['hoodie'])] })).toMatch(/and it is nothing you wore in the last two days\.$/);
});

test('is honest about clothes that are too light or too warm, and about the colours', () => {
  expect(say(outfit, -15, { tooLight: true })).toBe('Your warmest clothes, but still light for \u221215 degrees.');
  expect(say(outfit, 1)).toBe('A little light for 1 degree.');
  expect(say(outfit.slice(1), 22)).toBe('On the warm side for 22 degrees.');
  expect(say(outfit.slice(2), 24)).toBe('Light enough for 24 degrees.');
});

test('mentions rain and rarely worn clothes', () => {
  const wet = [...outfit.slice(0, 4), garment('boots', 'shoes', { rainOk: true, name: 'Timberlands' })];
  expect(say(wet, 5, { wet: true })).toBe('Warm enough for 5 degrees, and the Timberlands can take the rain.');
  const worn = [ago(20, ['jacket', 'tee', 'jeans'])];
  expect(say(outfit, 5, { worn, rare: true })).toMatch(/you have not worn the grey hoodie for a long time\.$/);
});

test('names colours the way people do', () => {
  const names = {
    '#111111': 'black', '#8A8A8C': 'grey', '#FFFFFF': 'white', '#1B2A4A': 'navy', '#3B6FD4': 'blue', '#C0392B': 'red',
    '#D9C7A3': 'beige', '#5A3A22': 'brown', '#2E7D32': 'green', '#F2C80F': 'yellow', '#E8A0B4': 'pink', '#7A3FA0': 'purple',
  };
  for (const [hex, name] of Object.entries(names)) expect([hex, colourName(hex)]).toEqual([hex, name]);
  expect(colourName('')).toBeNull();
  expect(phrase(garment('x', 'tshirt', { colors: grey }))).toBe('the grey T-shirt');
  expect(phrase(garment('x', 'tshirt', { colors: grey, pattern: 'multicolor' }))).toBe('the T-shirt');
  expect(spokenName(hoodie)).toBe('Grey hoodie');
});

test('every garment of an outfit fits on the tile, and none is covered', () => {
  const tile = { width: 358, height: 410 };
  const extra = [garment('beanie', 'beanie')];
  const summer = [garment('tee', 'tshirt'), garment('shorts', 'shorts'), garment('socks', 'socks'), garment('shoes', 'shoes')];
  const dress = [garment('dress', 'dress'), garment('flats', 'flats'), garment('bag', 'handbag')];
  const winterDress = [
    garment('coat', 'coat'), garment('cardigan', 'cardigan'), garment('dress', 'dress'), garment('tights', 'tights'),
    garment('boots', 'boots'), garment('bag', 'handbag'),
  ];
  const skirt = [garment('top', 'top'), garment('skirt', 'skirt'), garment('tights', 'tights'), garment('heels', 'heels'), garment('bag', 'handbag')];
  for (const garments of [outfit, outfit.slice(1), outfit.slice(2), [...extra, ...outfit], summer, dress, winterDress, skirt]) {
    const placed = layOut(garments, tile);
    expect(placed).toHaveLength(garments.length);
    placed.forEach(({ shape: t }, index) => {
      expect(Math.min(t.left, t.top)).toBeGreaterThanOrEqual(0);
      expect(t.left + t.width).toBeLessThanOrEqual(tile.width);
      expect(t.top + t.height).toBeLessThanOrEqual(tile.height);
      // On a grid over the garment, count what is not under a later one.
      const free = Array.from({ length: 400 }, (_, i) => ({
        x: t.left + ((i % 20) + 0.5) * (t.width / 20), y: t.top + (Math.floor(i / 20) + 0.5) * (t.height / 20),
      })).filter(({ x, y }) =>
        placed.slice(index + 1).every(({ shape: o }) =>
          x < o.left || x > o.left + o.width || y < o.top || y > o.top + o.height));
      expect(free.length / 400).toBeGreaterThan(0.45);
    });
  }
});

test('garments are read and tapped from top to bottom', () => {
  const placed = layOut([garment('beanie', 'beanie'), ...outfit], { width: 358, height: 410 });
  const areas = touchAreas(placed);
  expect(areas.map(({ garment: { id } }) => id)).toEqual(['beanie', 'jacket', 'hoodie', 'tee', 'jeans', 'shoes']);
  const [tee, jeans] = [areas[3]!.area, areas[4]!.area];
  expect(jeans.top).toBeGreaterThanOrEqual(tee.top + tee.height - 0.001);
  expect(jeans.height).toBeGreaterThan(44);
});

test('judges warmth for this owner, as learned from ratings', () => {
  const light = outfit.filter(({ id }) => id !== 'jacket');
  expect(say(light, 14)).toMatch(/^Warm enough for/);
  expect(say(light, 14, { warmthOffset: 0.4 })).toMatch(/^A little light for/);
});

test('a beanie makes no outfit too warm', () => {
  const warm = [...outfit, garment('beanie', 'beanie', { warmth: 5 })];
  for (const feels of [-5, 0, 3, 6]) expect(say(warm, feels)).toBe(say(outfit, feels));
});

test('what the learned taste sees in an outfit goes first', () => {
  const facts = {
    plan: { breakdown, rare: false }, garments: outfit, weather: weather(5),
    history: { worn: [], passed: [], rejected: [] }, tooLight: false, warmthOffset: 0, position: 0,
  };
  expect(reason({ ...facts, liked: 'you tend to like navy with beige' })).toBe(
    'Warm enough for 5 degrees, and you tend to like navy with beige.',
  );
  expect(reason({ ...facts, position: 1, liked: 'you tend to like navy with beige' })).toBe(
    'Warm enough for 5 degrees, and you tend to like navy with beige.',
  );
  // Not when the outfit is all the warmth there is.
  expect(reason({ ...facts, tooLight: true, liked: 'you tend to like navy with beige' })).toBe(
    'Your warmest clothes, but still light for 5 degrees.',
  );
});
