import { describe, expect, it } from 'vitest';

import { suggest, targetClo, totalClo } from '../../outfits/engine';
import { garment, input, random, weather } from '../../outfits/engine/testing';
import type { OutfitItem, OutfitPlan, SuggestInput } from '../../outfits/types';
import { CATEGORY_INFO } from '../../wardrobe/categories';
import type { Category, Garment } from '../../wardrobe/types';

import { pairKey, type RatedDay, type RatingInput, type Score, type WarmthFelt } from '../types';
import { learn, NOTHING_LEARNED, ratingValue } from './learn';

const item = (id: string, category: Category, hex = '#222222', patch: Partial<Garment> = {}) =>
  garment(id, category, { seasons: [], colors: [{ hex, share: 1 }], ...patch });

const dateOf = (n: number) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
const scores = (score: number): RatingInput => ({
  look: score as Score, feel: score as Score, comfort: score as Score, warmth: 'right', note: '',
});

function day(n: number, worn: Garment[], rating: number | RatingInput, feels: number | null = 10): RatedDay {
  const date = dateOf(n);
  const items: OutfitItem[] = worn.map(({ id, category }) => ({ slot: CATEGORY_INFO[category].slot, garmentId: id }));
  return {
    wearId: `w${n}`, date, complete: true,
    outfit: {
      id: `o${n}`, date, outcome: 'chosen', items, score: 1, rare: false,
      breakdown: { warmth: 1, taste: 1, colour: 1, freshness: 1, pattern: 1 },
    },
    weather: feels === null ? null : weather(feels, { date }),
    rating: { ...(typeof rating === 'number' ? scores(rating) : rating), id: `r${n}`, createdAt: n, updatedAt: n },
  };
}

const tee = item('tee', 'tshirt');
const hoodie = item('hoodie', 'hoodie');
const red = item('red', 'hoodie', '#cc2222');
const jeans = item('jeans', 'pants', '#223355');
const chinos = item('chinos', 'pants', '#bbaa77');
const shoes = item('shoes', 'shoes');
const clothes = [tee, hoodie, red, jeans, chinos, shoes];

it('knows nothing without ratings', () => {
  expect(learn([], clothes)).toEqual(NOTHING_LEARNED);
});

it('turns scores into 0 to 1, with looks first', () => {
  expect([1, 3, 5].map((n) => ratingValue(scores(n)))).toEqual([0, 0.5, 1].map((n) => expect.closeTo(n)));
  expect(ratingValue({ look: 5, feel: 1, comfort: 1 })).toBeCloseTo(0.5);
  expect(ratingValue({ look: 1, feel: 1, comfort: 5 })).toBeCloseTo(0.2);
});

describe('liking', () => {
  it.each([0, 3, 5])('survives one bad rating among five good ones, whenever it comes (%i)', (bad) => {
    const days = Array.from({ length: 6 }, (_, n) => day(n * 4, [tee, hoodie, jeans, shoes], n === bad ? 1 : 5));
    const { taste } = learn(days, clothes);
    for (const { id } of [tee, hoodie, jeans, shoes]) expect(taste[id]).toBeGreaterThan(0.6);
  });

  it('moves with every rating, and never leaves 0 to 1', () => {
    const after = (n: number, score: number) =>
      learn(Array.from({ length: n }, (_, i) => day(i, [tee, hoodie, jeans, shoes], score)), clothes).taste.hoodie!;
    expect([1, 3, 10].map((n) => after(n, 1))).toEqual([1, 3, 10].map((n) => after(n, 1)).sort((a, b) => b - a));
    expect(after(1, 1)).toBeGreaterThan(0.3);
    expect(after(200, 1)).toBeGreaterThanOrEqual(0);
    expect(after(200, 1)).toBeLessThan(0.05);
    expect(after(200, 5)).toBeLessThanOrEqual(1);
  });

  it('expects the same of clothes of the same kind', () => {
    const blacks = [1, 2, 3].map((n) => item(`black${n}`, 'hoodie'));
    const reds = [1, 2, 3].map((n) => item(`red${n}`, 'hoodie', '#cc2222'));
    const days = [0, 1, 2, 3].flatMap((n) => [
      day(n * 2, [tee, blacks[n % 2]!, jeans], 5), day(n * 2 + 1, [tee, reds[n % 2]!, jeans], 1),
    ]);
    const { taste } = learn(days, [...blacks, ...reds, tee, jeans]);
    expect(taste.black3).toBeGreaterThan(taste.red3! + 0.2);
    expect(taste.black1).toBeGreaterThan(taste.black3!);
    expect(taste.red1).toBeLessThan(taste.red3!);
  });

  it('does not hold it against clothes that they were never rated', () => {
    // Someone who likes everything: an unrated garment is expected to be liked as well.
    const days = Array.from({ length: 10 }, (_, n) => day(n, [tee, hoodie, jeans, shoes], 4));
    const { taste } = learn(days, clothes);
    expect(taste.chinos).toBeCloseTo(taste.jeans!, 1);
    expect(taste.red).toBeGreaterThan(0.6);
  });

  it('counts a covered T-shirt half, and recent ratings a little more', () => {
    const { taste } = learn([day(0, [tee, hoodie, jeans], 1)], [tee, hoodie, jeans]);
    expect(taste.tee).toBeGreaterThan(taste.hoodie!);
    const order = (first: number, second: number) =>
      learn([day(0, [hoodie, jeans], first), day(180, [hoodie, jeans], second)], clothes).taste.hoodie!;
    expect(order(1, 5)).toBeGreaterThan(order(5, 1));
  });

  it('forgets clothes that are gone, and copes with incomplete days', () => {
    const gone = { ...day(0, [hoodie, jeans], 5), complete: false };
    const { taste, pairs } = learn([gone, day(1, [item('lost', 'tshirt'), jeans], 5)], clothes);
    expect(taste).not.toHaveProperty('lost');
    expect(pairs).toEqual({});
    expect(Object.values(taste).every(Number.isFinite)).toBe(true);
    expect(learn([{ ...gone, outfit: { ...gone.outfit, items: [] } }], []).taste).toEqual({});
  });
});

describe('pairs', () => {
  it('needs two days together, and garments that could be seen', () => {
    const one = [day(0, [tee, hoodie, jeans], 5)];
    expect(learn(one, clothes).pairs).toEqual({});
    const { pairs } = learn([...one, day(1, [tee, hoodie, jeans], 5), day(2, [tee, chinos], 5)], clothes);
    expect(Object.keys(pairs)).toEqual([pairKey('hoodie', 'jeans')]);
  });

  it('tells a bad match from bad clothes, and the engine listens', () => {
    const wardrobe = [tee, item('tee2', 'tshirt'), hoodie, item('grey', 'hoodie'), jeans, item('black', 'pants'), shoes];
    const [, , a, b, c, d] = wardrobe as [Garment, Garment, Garment, Garment, Garment, Garment];
    // Every garment is liked once and disliked once a round. Only the matches differ.
    const days = Array.from({ length: 6 }, (_, n) => [
      day(n * 4, [tee, a, c, shoes], 5), day(n * 4 + 1, [tee, a, d, shoes], 1),
      day(n * 4 + 2, [tee, b, c, shoes], 1), day(n * 4 + 3, [tee, b, d, shoes], 5),
    ]).flat();
    const { taste, pairs } = learn(days, wardrobe);
    expect(Math.abs(taste[a.id]! - taste[b.id]!)).toBeLessThan(0.05);
    expect(pairs[pairKey(a.id, c.id)]).toBeGreaterThan(pairs[pairKey(a.id, d.id)]! + 0.4);

    const ids = ({ items }: OutfitPlan) => items.map(({ garmentId }) => garmentId);
    const { outfits } = suggest(input(wardrobe, weather(10), { count: 20, taste, pairs }));
    const tasteOf = (mid: Garment, bottom: Garment) =>
      outfits.find((plan) => ids(plan).includes(mid.id) && ids(plan).includes(bottom.id))!.breakdown.taste;
    expect(tasteOf(a, c)).toBeGreaterThan(tasteOf(a, d) + 0.05);
    expect(tasteOf(b, d)).toBeGreaterThan(tasteOf(b, c) + 0.05);
    for (const { score } of outfits) expect(score).toBeLessThanOrEqual(1);
  });
});

describe('warmth', () => {
  const felt = (warmth: WarmthFelt): RatingInput => ({ ...scores(4), warmth });
  const outfit = [tee, hoodie, jeans, shoes];
  const fits = 33 - (totalClo(outfit) + 0.6) * 13.5;
  const offset = (days: RatedDay[], all = clothes) => learn(days, all).warmthOffset;
  const times = (n: number, warmth: WarmthFelt, feels: number | null) =>
    Array.from({ length: n }, (_, i) => day(i, outfit, felt(warmth), feels));

  it('learns from outfits that suited the day, up to a limit', () => {
    expect(targetClo(fits)).toBeCloseTo(totalClo(outfit));
    expect(offset(times(1, 'cold', fits))).toBe(0.05);
    expect(offset(times(2, 'hot', fits))).toBe(-0.1);
    expect(offset(times(5, 'right', fits))).toBe(0);
    expect(offset([...times(3, 'cold', fits), ...[3, 4, 5].map((n) => day(n, outfit, felt('hot'), fits))])).toBe(0);
    for (const warmth of ['cold', 'hot'] as const) expect(Math.abs(offset(times(50, warmth, fits)))).toBeLessThanOrEqual(0.4);
    const many = Array.from({ length: 50 }, (_, i) => day(i, outfit, felt('cold'), fits + 13.5 * 0.1));
    expect(offset(many)).toBe(0.4);
  });

  it('does not learn from a hoodie at 0 degrees, or a winter outfit in summer', () => {
    expect(totalClo(outfit)).toBeLessThan(targetClo(0) - 0.3);
    expect(offset(times(10, 'cold', 0))).toBe(0);
    expect(offset(times(10, 'hot', 25))).toBe(0);
    // The other way round it does say something.
    expect(offset(times(2, 'hot', 0))).toBe(-0.1);
    expect(offset(times(2, 'cold', 25))).toBe(0.1);
  });

  it('skips days without weather or with clothes that are gone', () => {
    expect(offset(times(3, 'cold', null))).toBe(0);
    expect(offset(times(3, 'hot', fits).map((d) => ({ ...d, complete: false })))).toBe(0);
    expect(offset(times(3, 'hot', fits), clothes.filter(({ id }) => id !== 'hoodie'))).toBe(0);
  });
});

describe('with the engine', () => {
  const wardrobe = [
    ...['#eeeeee', '#222222', '#777777', '#eeeeee'].map((hex, n) => item(`tee${n}`, 'tshirt', hex)),
    ...['#222222', '#777777', '#223355', '#225533'].map((hex, n) => item(`hoodie${n}`, 'hoodie', hex)),
    ...['#223355', '#222222', '#bbaa77', '#777777'].map((hex, n) => item(`pants${n}`, 'pants', hex)),
    item('shoes0', 'shoes', '#eeeeee'), item('shoes1', 'shoes'),
  ];
  const ids = ({ items }: OutfitPlan) => items.map(({ garmentId }) => garmentId);
  const find = (id: string) => wardrobe.find((g) => g.id === id)!;

  it('offers a garment clearly less after several bad ratings', () => {
    const request = (patch: Partial<SuggestInput>) => suggest(input(wardrobe, weather(10), { count: 5, ...patch })).outfits;
    const [favourite] = request({});
    const id = favourite!.items.find(({ slot }) => slot === 'mid')!.garmentId;
    const rank = (plans: OutfitPlan[]) => plans.findIndex((plan) => ids(plan).includes(id));
    const others = wardrobe.filter((g) => g.category === 'hoodie' && g.id !== id);
    const days = Array.from({ length: 8 }, (_, n) =>
      n % 2 === 0
        ? day(n, [find('tee0'), find(id), find(`pants${n / 2}`), find('shoes0')], 1)
        : day(n, [find('tee0'), others[n % 3]!, find(`pants${(n - 1) / 2}`), find('shoes0')], 4));
    const { taste, pairs } = learn(days, wardrobe);
    expect(rank(request({}))).toBe(0);
    for (const other of others) expect(taste[id]).toBeLessThan(taste[other.id]! - 0.15);
    const after = request({ taste, pairs });
    expect(after).toHaveLength(5);
    expect(rank(after.slice(0, 3))).toBe(-1);
  });

  it('answers ten days of "too cold" at 1 degree with the jacket over the hoodie', () => {
    const jacket = item('jacket', 'jacket', '#222222', { warmth: 4 });
    const shoes2 = item('shoes2', 'shoes');
    const before = [tee, hoodie, jeans, shoes, shoes2];
    const days: RatedDay[] = [];
    const history: SuggestInput['history'] = { worn: [], passed: [], rejected: [] };
    for (let n = 0; n < 13; n++) {
      // Three days without a jacket, then ten with it.
      const owned = n < 3 ? before : [...before, jacket];
      const date = dateOf(n);
      const learned = learn(days, [...before, jacket]);
      if (n <= 3) expect(learned.warmthOffset).toBe(0);
      const { outfits } = suggest(input(owned, weather(1, { date }), { history, ...learned }));
      const worn = ids(outfits[0]!);
      expect(worn).toContain('hoodie');
      if (n >= 3) expect(worn).toContain('jacket');
      const choice = owned.filter(({ id }) => worn.includes(id));
      days.push(day(n, choice, { ...scores(3), warmth: 'cold' }, 1));
      history.worn.unshift({ date, garmentIds: worn });
    }
    const { warmthOffset } = learn(days, [...before, jacket]);
    expect(warmthOffset).toBeGreaterThan(0);
    expect(warmthOffset).toBeLessThanOrEqual(0.4);
  });

  it('brings favourites forward over 30 days, and keeps the variety', () => {
    const liked = new Set(['hoodie1', 'pants2', 'tee2']);
    const disliked = new Set(['hoodie0', 'pants1']);
    const simulate = (seed: number, learning: boolean) => {
      const { int, chance } = random(seed);
      const days: RatedDay[] = [];
      const history: SuggestInput['history'] = { worn: [], passed: [], rejected: [] };
      const worn: string[][] = [];
      for (let n = 0; n < 30; n++) {
        const date = dateOf(n);
        const learned = learning ? learn(days, wardrobe) : NOTHING_LEARNED;
        const { outfits } = suggest(input(wardrobe, weather(8 + int(5), { date }), { history, ...learned }));
        expect(outfits).toHaveLength(4);
        // Takes what the app puts first, so only learning can change what is worn.
        const choice = ids(outfits[0]!);
        worn.push(choice);
        history.worn.unshift({ date, garmentIds: choice });
        history.passed.unshift(...outfits.slice(1).map((plan) => ({ date, garmentIds: ids(plan) })));
        const opinion = 3 + choice.filter((id) => liked.has(id)).length - 2 * choice.filter((id) => disliked.has(id)).length;
        const score = Math.min(5, Math.max(1, opinion + (chance(0.2) ? 1 : 0)));
        // Now and then a day is not rated.
        if (chance(0.8)) days.push(day(n, choice.map(find), score));
      }
      const late = worn.slice(10).flat();
      const count = (wanted: ReadonlySet<string>) => late.filter((id) => wanted.has(id)).length;
      return { liked: count(liked), disliked: count(disliked), worn };
    };
    let [likedMore, dislikedLess] = [0, 0];
    for (let seed = 1; seed <= 5; seed++) {
      const [before, after] = [simulate(seed, false), simulate(seed, true)];
      likedMore += after.liked - before.liked;
      dislikedLess += before.disliked - after.disliked;
      const visible = after.worn.map((outfit) => outfit.filter((id) => !id.startsWith('tee')).sort().join());
      // Different looks, and every hoodie and pair of pants still gets its turn.
      expect(new Set(visible).size).toBeGreaterThanOrEqual(12);
      visible.slice(1).forEach((look, index) => expect(look).not.toBe(visible[index]));
      const seen = new Set(after.worn.flat());
      expect(wardrobe.filter(({ id }) => seen.has(id)).length).toBeGreaterThanOrEqual(wardrobe.length - 2);
    }
    if (process.env.TIMINGS) console.log({ likedMore, dislikedLess });
    expect(likedMore).toBeGreaterThan(0);
    expect(dislikedLess).toBeGreaterThan(0);
  });
});
