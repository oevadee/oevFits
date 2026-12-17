import { garment, weather } from '../../engine/testing';
import { readBasis } from '../basis';
import { planDay, type PlanRequest } from '../planDay';
import { resetOutfits } from '../testing';

const mockLearned = { taste: {}, pairs: {}, warmthOffset: 0.15 };
const mockValues = new Map<string, string>();
jest.mock('@/outfits/storage', () => jest.requireActual('../testing').storage);
jest.mock('@/ratings/learn', () => ({ loadLearned: async () => ({ ...mockLearned }) }));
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
  // More outfits use what was learned since, and keep the weather of the first ones.
  const more = await planDay({ ...request, weather: weather(2), mode: 'more' });
  expect(more.addedIds).toHaveLength(1);
  expect(more.basis).toEqual({ ...basis, warmthOffset: 0.2 });
  expect(readBasis(day.date)).toEqual(more.basis);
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
  const before = first.outfits.length;
  const more = await planDay({ ...request, garments: [...few, tee], count: 4, mode: 'more' });
  expect(more.outfits.length).toBeGreaterThan(before);
  const added = more.outfits.find(({ id }) => id === more.addedIds[0])!;
  expect(added.items).toContainEqual({ slot: 'base', garmentId: 'new' });
});
