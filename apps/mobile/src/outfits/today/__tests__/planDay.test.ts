import { garment, weather } from '@oevfits/core/outfits/engine/testing';

import { readBasis } from '../basis';
import { planDay, type PlanRequest } from '../planDay';
import { resetOutfits } from '../testing';

const mockLearned = { taste: {}, pairs: {}, warmthOffset: 0.15 };
const mockValues = new Map<string, string>();
jest.mock('@/outfits/storage', () => jest.requireActual('../testing').storage);
jest.mock('@/ratings/learn', () => ({ loadLearned: async () => ({ ...mockLearned }) }));
jest.mock('@/taste/load', () => jest.requireActual('@/taste/testing').load);
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockValues.get(key) ?? null,
    setItemSync: (key: string, value: string) => void mockValues.set(key, value),
  },
}));

const day = weather(1);
const garments = [
  garment('tee', 'tshirt'), garment('hoodie', 'hoodie'), garment('parka', 'jacket', { warmth: 4 }),
  garment('pants', 'pants'), garment('shoes1', 'shoes'), garment('shoes2', 'shoes'),
];
const request: PlanRequest = { date: day.date, garments, weather: day, count: 1, mode: 'fill' };

beforeEach(() => {
  resetOutfits();
  mockValues.clear();
  mockLearned.warmthOffset = 0.15;
});

it('remembers the warmth the outfits were made for', async () => {
  const basis = { date: day.date, feelsDay: 1, wet: false, tooLight: false, warmthOffset: 0.15 };
  expect((await planDay(request)).basis).toEqual(basis);
  // Nothing is made now, so what is known comes from before.
  mockLearned.warmthOffset = 0.2;
  expect((await planDay(request)).basis).toEqual(basis);
  // Another set is made for the weather of now, with what was learned since.
  const others = await planDay({ ...request, weather: weather(2), mode: 'others' });
  expect(others.addedIds).toHaveLength(1);
  expect(others.basis).toEqual({ ...basis, feelsDay: 2, warmthOffset: 0.2 });
  expect(readBasis(day.date)).toEqual(others.basis);
  expect(readBasis('2026-12-18')).toBeNull();
});

it('reads what an older version wrote down', () => {
  mockValues.set('today.basis', JSON.stringify({ date: day.date, feelsDay: 1, wet: false, tooLight: false }));
  expect(readBasis(day.date)).toMatchObject({ feelsDay: 1, warmthOffset: 0 });
});

it('brings a T-shirt that was added after the outfits were made', async () => {
  const few = garments.filter(({ id }) => id !== 'parka');
  const first = await planDay({ ...request, garments: few, count: 4 });
  const [year, month, date] = day.date.split('-').map(Number);
  const tee = garment('new', 'tshirt', { createdAt: new Date(year!, month! - 1, date!, 12).getTime() });
  expect(first.outfits.length).toBeGreaterThan(0);
  const others = await planDay({ ...request, garments: [...few, tee], count: 4, mode: 'others' });
  expect(others.outfits[0]!.items).toContainEqual({ slot: 'base', garmentId: 'new' });
});

describe('"Show others"', () => {
  const large = [
    ...garments, garment('jeans', 'pants'), garment('chinos', 'pants'), garment('sweater', 'sweater'), garment('tee2', 'tshirt'),
  ];
  const lookOf = ({ items }: { items: { garmentId: string }[] }) => items.map(({ garmentId }) => garmentId).join();

  it.each([3, 4, 5])('replaces the set of %i, tap after tap, and never grows', async (count) => {
    const ask = { ...request, garments: large, count };
    let shown = await planDay(ask);
    const seen = new Set(shown.outfits.map(lookOf));
    for (let tap = 0; tap < 12; tap += 1) {
      const next = await planDay({ ...ask, mode: 'others' });
      expect(next.outfits).toHaveLength(count);
      expect(new Set(next.outfits.map(lookOf)).size).toBe(count);
      // None of the old set stays.
      const before = shown.outfits.map(lookOf);
      expect(next.outfits.filter((outfit) => before.includes(lookOf(outfit)))).toEqual([]);
      if (tap === 0) for (const outfit of next.outfits) expect(seen.has(lookOf(outfit))).toBe(false);
      next.outfits.forEach((outfit) => seen.add(lookOf(outfit)));
      shown = next;
      // What the screen asks for right after it adds nothing.
      expect((await planDay(ask)).outfits).toEqual(next.outfits);
    }
  });

  it('keeps the set when there is nothing else', async () => {
    const few = garments.filter(({ id }) => id !== 'shoes2');
    const first = await planDay({ ...request, garments: few, count: 4 });
    const next = await planDay({ ...request, garments: few, count: 4, mode: 'others' });
    expect(next).toMatchObject({ outfits: first.outfits, addedIds: [], problem: { kind: 'exhausted' } });
  });
});

it('shows no more than asked for, also when an older app has added more', async () => {
  const many = [...garments, garment('jeans', 'pants'), garment('sweater', 'sweater')];
  expect((await planDay({ ...request, garments: many, count: 5 })).outfits).toHaveLength(5);
  expect((await planDay({ ...request, garments: many, count: 3 })).outfits).toHaveLength(3);
});

it('a lock hides the outfits without it, brings ones with it, and unlocking brings the first ones back', async () => {
  const shown = { ...request, count: 2 };
  const first = await planDay(shown);
  const ids = (plan: Awaited<ReturnType<typeof planDay>>) => plan.outfits.map(({ items }) => items.map(({ garmentId }) => garmentId));
  const locked = await planDay({ ...shown, locked: ['shoes2'] });
  expect(locked.outfits.length).toBeGreaterThan(0);
  for (const outfit of ids(locked)) expect(outfit).toContain('shoes2');
  expect((await planDay(shown)).outfits.map(({ id }) => id)).toEqual(first.outfits.map(({ id }) => id));
});

it('an occasion shows only outfits of clothes tagged with it, and All brings the first ones back', async () => {
  const tagged = garments.map((g) => (g.id === 'shoes1' ? g : { ...g, occasions: ['work' as const] }));
  const shown = { ...request, garments: tagged, count: 2 };
  const first = await planDay(shown);
  const work = await planDay({ ...shown, occasion: 'work' });
  expect(work.outfits.length).toBeGreaterThan(0);
  for (const outfit of work.outfits) expect(outfit.items.map(({ garmentId }) => garmentId)).not.toContain('shoes1');
  expect((await planDay(shown)).outfits.map(({ id }) => id)).toEqual(first.outfits.map(({ id }) => id));
});
