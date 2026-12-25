import { suggest } from '@oevfits/core/outfits/engine';
import { garment, input, random, randomWardrobe, weather } from '@oevfits/core/outfits/engine/testing';
import type { DayOutfit } from '@oevfits/core/outfits/types';

import { featuresOf } from '@/taste';

import { planDay, type DayPlan, type PlanRequest } from '../planDay';
import { resetOutfits, storage } from '../testing';

jest.mock('@/outfits/storage', () => jest.requireActual('../testing').storage);
jest.mock('@/ratings/learn', () => ({ loadLearned: async () => ({ taste: {}, pairs: {}, warmthOffset: 0 }) }));
const mockTaste: { current: import('@/taste').TasteModel | null } = { current: null };
jest.mock('@/taste/load', () => ({
  loadTasteModel: async () => mockTaste.current ?? jest.requireActual('@oevfits/core/taste/model').EMPTY_MODEL,
}));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => {} } }));
jest.setTimeout(120_000);

// What the owner asked for, word for word: every tap on "Show others" brings new combinations of the
// clothes there are, and the same ones only when there is no other combination left.

const keyOf = ({ items }: Pick<DayOutfit, 'items'>) => items.map(({ garmentId }) => garmentId).sort().join(' ');
const several = (category: Parameters<typeof garment>[1], count: number, patch = {}) =>
  Array.from({ length: count }, (_, i) => garment(`${category}${i + 1}`, category, { seasons: [], ...patch }));

beforeEach(() => {
  resetOutfits();
  mockTaste.current = null;
});

/** Taps until everything had its turn. Checks each set, and returns everything that was shown. */
async function tapThrough(request: Omit<PlanRequest, 'mode'>, total: number): Promise<Set<string>> {
  const { count } = request;
  const size = Math.min(count, total);
  const seen = new Set<string>();
  const check = (plan: DayPlan) => {
    const keys = plan.outfits.map(keyOf);
    expect(keys).toHaveLength(size);
    expect(new Set(keys).size).toBe(size);
    // As many new ones as there still are.
    expect(keys.filter((key) => !seen.has(key))).toHaveLength(Math.min(size, total - seen.size));
    keys.forEach((key) => seen.add(key));
    return keys;
  };
  check(await planDay({ ...request, mode: 'fill' }));
  for (let tap = 1; tap < Math.ceil(total / count); tap += 1) check(await planDay({ ...request, mode: 'others' }));
  expect(seen.size).toBe(total);

  // After that it goes round: nothing waits longer than everything else takes.
  const lastSeen = new Map<string, number>();
  const rounds = 3 * Math.ceil(total / count) + 3;
  for (let tap = 0; tap < rounds; tap += 1) {
    const { outfits } = await planDay({ ...request, mode: 'others' });
    expect(outfits).toHaveLength(size);
    for (const outfit of outfits) {
      expect(tap - (lastSeen.get(keyOf(outfit)) ?? 0)).toBeLessThanOrEqual(Math.ceil(total / count) + 2);
      lastSeen.set(keyOf(outfit), tap);
    }
  }
  expect(lastSeen.size).toBe(total);
  return seen;
}

it('one T-shirt, two beanies and two pairs of shoes are four outfits, all in the first set', async () => {
  const day = weather(0);
  const garments = [
    ...several('tshirt', 1), ...several('hoodie', 1, { warmth: 4 }), ...several('jacket', 1, { warmth: 5 }), ...several('pants', 1),
    garment('shoes1', 'shoes', { warmth: 3 }), garment('shoes2', 'shoes', { warmth: 4 }),
    garment('beanie1', 'beanie', { warmth: 4 }), garment('beanie2', 'beanie', { warmth: 5 }),
  ];
  for (const count of [4, 5]) {
    resetOutfits();
    const { outfits } = await planDay({ date: day.date, garments, weather: day, count, mode: 'fill' });
    const pairs = outfits.map(({ items }) => items.filter(({ slot }) => slot === 'head' || slot === 'shoes').map(({ garmentId }) => garmentId).join('+'));
    expect(pairs.sort()).toEqual(['beanie1+shoes1', 'beanie1+shoes2', 'beanie2+shoes1', 'beanie2+shoes2']);
  }
  resetOutfits();
  await tapThrough({ date: day.date, garments, weather: day, count: 3 }, 4);
});

it('one set of clothes is always one outfit', async () => {
  const day = weather(0);
  const garments = (['tshirt', 'hoodie', 'jacket', 'pants', 'shoes', 'beanie'] as const).flatMap((category) => several(category, 1));
  const request = { date: day.date, garments, weather: day, count: 4 };
  const first = await planDay({ ...request, mode: 'fill' });
  expect(first.outfits).toHaveLength(1);
  expect(await planDay({ ...request, mode: 'others' })).toMatchObject({ outfits: first.outfits, addedIds: [] });
});

it('in the cold, every T-shirt, hoodie, jacket, pants, shoes and beanie goes with every other', async () => {
  const day = weather(0);
  for (let seed = 1; seed <= 25; seed += 1) {
    resetOutfits();
    const { int } = random(seed * 31);
    const sizes = [1 + int(3), 1 + int(2), 1 + int(2), 1 + int(3), 1 + int(3), 1 + int(3)] as const;
    const garments = (['tshirt', 'hoodie', 'jacket', 'pants', 'shoes', 'beanie'] as const).flatMap((category, i) => several(category, sizes[i]!));
    const total = sizes.reduce((product, size) => product * size, 1);
    if (total > 120) continue;
    await tapThrough({ date: day.date, garments, weather: day, count: 3 + int(3) }, total);
  }
});

it('locked in: every combination that wears the locked clothes, and only those', async () => {
  const day = weather(0);
  for (let seed = 1; seed <= 15; seed += 1) {
    resetOutfits();
    const { int } = random(seed * 47);
    const sizes = [1 + int(3), 1 + int(2), 1 + int(2), 1 + int(3), 1 + int(3), 1 + int(3)] as const;
    const categories = ['tshirt', 'hoodie', 'jacket', 'pants', 'shoes', 'beanie'] as const;
    const garments = categories.flatMap((category, i) => several(category, sizes[i]!));
    // One or two slots locked, on the first garment of each.
    const lockedSlots = [int(6), int(6)].slice(0, 1 + int(2));
    const locked = [...new Set(lockedSlots)].map((i) => `${categories[i]}1`);
    const total = sizes.reduce((product, size, i) => product * (lockedSlots.includes(i) ? 1 : size), 1);
    if (total > 100) continue;
    const seen = await tapThrough({ date: day.date, garments, weather: day, count: 3 + int(3), locked }, total);
    for (const key of seen) for (const id of locked) expect(key.split(' ')).toContain(id);
  }
});

it('in summer, with and without a cap, and with every pair of socks', async () => {
  const day = weather(27, { date: '2026-07-10' });
  const garments = [...several('tshirt', 2), ...several('shorts', 2), ...several('shoes', 2), ...several('socks', 2), ...several('hat', 1)];
  const seen = await tapThrough({ date: day.date, garments, weather: day, count: 4 }, 2 * 2 * 2 * 2 * 2);
  expect([...seen].filter((key) => key.includes('hat1'))).toHaveLength(16);
});

it('at any temperature, every T-shirt, pair of shoes and headwear can be swapped for another, thin or thick', () => {
  const levels = [1, 3, 5] as const;
  for (let feels = -12; feels <= 32; feels += 1) {
    const day = weather(feels, { date: feels > 14 ? '2026-07-10' : '2026-12-17' });
    const garments = [
      ...(['tshirt', 'shoes', 'beanie', 'hat'] as const).flatMap((category) =>
        levels.map((warmth) => garment(`${category}${warmth}`, category, { seasons: [], warmth }))),
      ...several('hoodie', 1), ...several('jacket', 1, { warmth: 4 }), ...several('pants', 2), ...several('shorts', 1),
    ];
    const seen = new Set(suggest(input(garments, day, { count: 100_000 })).outfits.map(keyOf));
    expect([feels, seen.size > 0]).toEqual([feels, true]);
    for (const key of seen) {
      for (const category of ['tshirt', 'shoes', 'beanie', 'hat']) {
        const worn = key.split(' ').find((id) => id.startsWith(category));
        if (!worn) continue;
        for (const warmth of levels) {
          const swapped = key.split(' ').map((id) => (id === worn ? `${category}${warmth}` : id)).sort().join(' ');
          expect([feels, swapped, seen.has(swapped)]).toEqual([feels, swapped, true]);
        }
      }
    }
  }
});

it('any wardrobe and weather: whatever may be worn gets its turn', async () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    resetOutfits();
    const { int } = random(seed * 101);
    const day = weather(-8 + int(36), { wet: int(4) === 0 });
    const garments = randomWardrobe(seed * 13, 6 + int(7));
    const total = suggest(input(garments, day, { count: 100_000 })).outfits.length;
    if (total === 0 || total > 90) continue;
    await tapThrough({ date: day.date, garments, weather: day, count: 3 + int(3) }, total);
  }
});

it('"Not for me" takes away that one outfit and no other', async () => {
  const day = weather(0);
  const garments = [
    ...several('tshirt', 2), ...several('hoodie', 1), ...several('jacket', 1), ...several('pants', 1), ...several('shoes', 2), ...several('beanie', 2),
  ];
  const request = { date: day.date, garments, weather: day, count: 4 };
  const first = await planDay({ ...request, mode: 'fill' });
  const [gone] = first.outfits;
  await storage.rejectOutfit(gone!.id);
  const seen = new Set<string>();
  for (let tap = 0; tap < 8; tap += 1) {
    const { outfits } = await planDay({ ...request, mode: tap === 0 ? 'fill' : 'others' });
    expect(outfits).toHaveLength(4);
    outfits.forEach((outfit) => seen.add(keyOf(outfit)));
  }
  expect(seen.size).toBe(7);
  expect(seen.has(keyOf(gone!))).toBe(false);
});

it('dresses and tops with skirts, each with every bag and without one', async () => {
  const day = weather(24, { date: '2026-07-10' });
  const garments = [
    ...several('top', 2), ...several('skirt', 2), ...several('dress', 2), ...several('flats', 2), ...several('handbag', 2),
  ];
  // (2 tops x 2 skirts + 2 dresses) x 2 pairs of shoes x (no bag or one of 2).
  const seen = await tapThrough({ date: day.date, garments, weather: day, count: 4 }, (2 * 2 + 2) * 2 * 3);
  expect([...seen].filter((key) => key.includes('dress'))).toHaveLength(2 * 2 * 3);
  for (const key of seen) {
    const ids = key.split(' ');
    expect(ids.some((id) => id.startsWith('dress')) !== ids.some((id) => id.startsWith('skirt'))).toBe(true);
  }
});

it('on a cold day a skirt or a dress goes with every pair of tights, and pants with none', async () => {
  const day = weather(3);
  const garments = [
    ...several('top', 1), ...several('cardigan', 1), ...several('coat', 1), ...several('skirt', 1), ...several('pants', 1),
    ...several('dress', 2), ...several('boots', 1), ...several('tights', 2), ...several('socks', 1),
  ];
  // Top with skirt, and two dresses: each with either pair of tights. Top with pants: on their own.
  const seen = await tapThrough({ date: day.date, garments, weather: day, count: 3 }, 3 * 2 + 1);
  for (const key of seen) {
    const ids = key.split(' ');
    expect(ids).not.toContain('socks1');
    expect(ids.some((id) => id.startsWith('tights'))).toBe(!ids.includes('pants1'));
  }
});

it('locked in a dress and a bag: every combination with both', async () => {
  const day = weather(20, { date: '2026-07-10' });
  const garments = [
    ...several('tshirt', 2), ...several('pants', 1), ...several('dress', 2), ...several('heels', 2), ...several('handbag', 1),
  ];
  const seen = await tapThrough({ date: day.date, garments, weather: day, count: 3, locked: ['dress2', 'handbag1'] }, 2);
  for (const key of seen) expect(key.split(' ')).toEqual(expect.arrayContaining(['dress2', 'handbag1']));
});

it('with an occasion, every combination of the clothes tagged with it, and only those', async () => {
  const day = weather(22, { date: '2026-07-10' });
  const tag = (occasions: ('work' | 'sport')[]) => ({ seasons: [], occasions });
  const garments = [
    garment('tee1', 'tshirt', tag(['work'])), garment('tee2', 'tshirt', tag(['work', 'sport'])), garment('tee3', 'tshirt', tag([])),
    garment('pants1', 'pants', tag(['work'])), garment('pants2', 'pants', tag(['sport'])),
    garment('shoes1', 'shoes', tag(['work'])), garment('shoes2', 'shoes', tag(['work'])), garment('bag1', 'handbag', tag(['work'])),
  ];
  // 2 tops x 1 pair of pants x 2 pairs of shoes x (no bag or the bag).
  const seen = await tapThrough({ date: day.date, garments, weather: day, count: 3, occasion: 'work' }, 2 * 2 * 2);
  for (const key of seen) {
    for (const id of key.split(' ')) expect(garments.find((g) => g.id === id)!.occasions).toContain('work');
  }
});

it('a strong learned taste changes the order, never what gets its turn', async () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    resetOutfits();
    const { int, next } = random(seed * 211);
    const day = weather(-8 + int(36), { wet: int(4) === 0 });
    const garments = randomWardrobe(seed * 17, 6 + int(7));
    // Strong likes and dislikes of every feature these clothes can have.
    const weights = new Map<string, number>();
    for (const a of garments) {
      for (const b of garments) for (const feature of featuresOf([a, b])) weights.set(feature, weights.get(feature) ?? 6 * (next() - 0.5));
    }
    mockTaste.current = { weights, liked: new Map(), trust: 0.8, answers: 100 };
    const total = suggest(input(garments, day, { count: 100_000 })).outfits.length;
    if (total === 0 || total > 90) continue;
    await tapThrough({ date: day.date, garments, weather: day, count: 3 + int(3) }, total);
  }
});
