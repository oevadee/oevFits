import { CATEGORY_INFO } from '@/wardrobe/categories';
import type { Garment } from '@/wardrobe/types';

import { OUTFIT_SLOTS, type OutfitPlan, type SuggestInput } from '../../types';
import { inSeason, seasonOf } from '../rules';
import { suggest } from '../suggest';
import { garment, input, random, randomWardrobe, weather } from '../testing';
import { MAX_OVER, MAX_UNDER, NEAR_LIMIT, targetClo, totalClo } from '../warmth';

const ids = (plan: OutfitPlan) => plan.items.map(({ garmentId }) => garmentId);
const coreKey = (garmentIds: string[], garments: Garment[]) =>
  garmentIds
    .filter((id) => !['head', 'socks'].includes(CATEGORY_INFO[garments.find((g) => g.id === id)!.category].slot))
    .sort()
    .join(' ');

/** Every valid combination without socks and headwear, the slow and simple way. */
function everyCore({ garments, weather: day }: SuggestInput): Garment[][] {
  const season = seasonOf(day.date);
  const of = (slot: string) => garments.filter((g) => CATEGORY_INFO[g.category].slot === slot);
  const fits = (g: Garment) => inSeason(g, season);
  let shoes = of('shoes').filter(fits);
  if (day.wet && shoes.some((g) => g.rainOk)) shoes = shoes.filter((g) => g.rainOk);
  const bottoms = of('bottom').filter((g) => fits(g) && (g.category !== 'shorts' || day.feelsHigh >= 18));
  const result: Garment[][] = [];
  for (const base of of('base'))
    for (const mid of [null, ...of('mid').filter(fits)])
      for (const outer of [null, ...of('outer').filter(fits)])
        if (fits(base) || mid || outer)
          for (const bottom of bottoms)
            for (const shoe of shoes) result.push([base, mid, outer, bottom, shoe].filter((g) => g !== null));
  return result;
}

const YEAR = ['2026-01-10', '2026-04-10', '2026-07-10', '2026-10-10'];

test('never breaks a rule, whatever the wardrobe and the weather', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const { int, chance, pick } = random(seed * 7919);
    const garments = randomWardrobe(seed, 4 + int(24));
    const feels = -15 + int(51);
    const day = weather(feels, { date: pick(YEAR), wet: chance(0.3), feelsHigh: feels + int(6) });
    const some = () => garments.filter(() => chance(0.3)).map(({ id }) => id);
    const first = input(garments, day, { count: 3 + int(3) });
    const offered = suggest(first).outfits.map(ids);
    const rejected = offered.slice(0, 1);
    const exclude = offered.slice(1, 2);
    const request = {
      ...first,
      exclude,
      history: {
        worn: [{ date: '2026-01-01', garmentIds: some() }],
        passed: [],
        rejected: rejected.map((garmentIds) => ({ date: '2025-12-01', garmentIds })),
      },
    };
    const { outfits, problem, tooLight } = suggest(request);
    const context = JSON.stringify({ seed, feels, date: day.date, wet: day.wet });
    const season = seasonOf(day.date);
    const target = targetClo(feels);
    const cores = everyCore(request);
    const clos = cores.map(totalClo);

    expect(outfits.length).toBeLessThanOrEqual(request.count);
    if (outfits.length < request.count) expect(problem).not.toBeNull();
    else expect(problem).toBeNull();
    if (cores.length === 0) expect(problem?.kind).toBe('missing');
    else expect(problem?.kind).not.toBe('missing');
    const keys = outfits.map((plan) => coreKey(ids(plan), garments));
    expect(new Set(keys).size).toBe(keys.length);
    for (const banned of [...rejected, ...exclude]) expect(keys).not.toContain(coreKey(banned, garments));

    for (const plan of outfits) {
      const worn = ids(plan).map((id) => garments.find((g) => g.id === id)!);
      const slots = plan.items.map(({ slot }) => slot);
      const fail = (rule: string) => `${rule} ${context}`;
      expect(slots).toEqual(OUTFIT_SLOTS.filter((slot) => slots.includes(slot)));
      expect(slots).toEqual(worn.map((g) => CATEGORY_INFO[g.category].slot));
      for (const slot of ['base', 'bottom', 'shoes'] as const) expect(slots).toContain(slot);
      const layered = slots.includes('mid') || slots.includes('outer');
      for (const g of worn) {
        const tee = g.category === 'tshirt' && layered;
        expect([fail('season'), inSeason(g, season) || tee]).toEqual([fail('season'), true]);
        if (g.category === 'shorts') expect(day.feelsHigh).toBeGreaterThanOrEqual(18);
        if (g.category === 'socks') expect(worn.some(({ category }) => category === 'shorts')).toBe(true);
        if (g.category === 'beanie') expect(feels).toBeLessThanOrEqual(6);
        if (g.category === 'hat') expect(feels >= 12 && !day.wet).toBe(true);
        if (g.category === 'shoes' && day.wet && garments.some((s) => s.category === 'shoes' && s.rainOk && inSeason(s, season)))
          expect(g.rainOk).toBe(true);
      }
      const clo = totalClo(worn);
      // Socks and a beanie add at most 0.12 to the best of `cores`.
      if (tooLight) expect(clo).toBeGreaterThanOrEqual(Math.max(...clos) - NEAR_LIMIT - 1e-6);
      else expect([fail('cold'), clo >= target - MAX_UNDER - 1e-6]).toEqual([fail('cold'), true]);
      if (clo > target + MAX_OVER + 1e-6) {
        const lighter = clos.filter((c) => c >= target - MAX_UNDER && c <= target + MAX_OVER);
        expect([fail('hot'), lighter.length]).toEqual([fail('hot'), 0]);
      }
      expect(plan.score).toBeGreaterThan(0);
      expect(plan.score).toBeLessThanOrEqual(1);
    }
    const bases = outfits.map((plan) => plan.items.find(({ slot }) => slot === 'base')!.garmentId);
    if (new Set(bases).size < bases.length) {
      // A base came back, so no other base had anything left to offer.
      const possible = new Set(
        cores
          .filter((core) => {
            const clo = totalClo(core);
            const ok = tooLight ? clo >= Math.max(...clos) - 0.01 : clo >= target - MAX_UNDER && clo <= target + MAX_OVER;
            return ok && ![...rejected, ...exclude].some((b) => coreKey(b, garments) === core.map((g) => g.id).sort().join(' '));
          })
          .map(([base]) => base!.id),
      );
      for (const base of possible) expect([context, bases]).toEqual([context, expect.arrayContaining([base])]);
    }
    expect(suggest(request)).toEqual({ outfits, problem, tooLight });
    expect(suggest({ ...request, garments: [...garments].reverse() })).toEqual({ outfits, problem, tooLight });
  }
});

const tiny = [
  garment('tee1', 'tshirt'), garment('tee2', 'tshirt'), garment('hoodie', 'hoodie'), garment('jacket', 'jacket'),
  garment('jeans', 'pants'), garment('chinos', 'pants'), garment('shoes', 'shoes'),
];

test('a tiny wardrobe still gives three outfits at 2 degrees', () => {
  const { outfits, tooLight } = suggest(input(tiny, weather(2)));
  expect(outfits.length).toBeGreaterThanOrEqual(3);
  expect(tooLight).toBe(false);
});

test('spring to autumn T-shirts work in December, but only under a layer', () => {
  const { outfits } = suggest(input(tiny, weather(2, { date: '2026-12-17' })));
  expect(outfits.every(({ items }) => items.some(({ slot }) => slot === 'mid' || slot === 'outer'))).toBe(true);
  const bare = tiny.filter(({ category }) => category !== 'hoodie' && category !== 'jacket');
  expect(suggest(input(bare, weather(2)))).toEqual({
    outfits: [], problem: { kind: 'missing', needs: ['base'] }, tooLight: false,
  });
});

test('names everything that is missing', () => {
  expect(suggest(input([], weather(10))).problem).toEqual({ kind: 'missing', needs: ['base', 'bottom', 'shoes'] });
  // Shorts do not count on a cool day.
  const shorts = [garment('t', 'tshirt', { seasons: [] }), garment('s', 'shorts', { seasons: [] }), garment('x', 'shoes')];
  expect(suggest(input(shorts, weather(12))).problem).toEqual({ kind: 'missing', needs: ['bottom'] });
});

test('gives the warmest there is when nothing is warm enough', () => {
  const { outfits, tooLight } = suggest(input(tiny, weather(-15)));
  expect(tooLight).toBe(true);
  for (const { items } of outfits) expect(items.map(({ slot }) => slot)).toEqual(['outer', 'mid', 'base', 'bottom', 'shoes']);
});

test('a T-shirt is enough on a hot day, with socks in the shorts', () => {
  const summer = [...tiny, garment('shorts', 'shorts'), garment('socks', 'socks')].map((g) => ({ ...g, seasons: [] }));
  const { outfits } = suggest(input(summer, weather(29, { date: '2026-07-01' })));
  for (const { items } of outfits) expect(items.some(({ slot }) => slot === 'mid' || slot === 'outer')).toBe(false);
  expect(ids(outfits[0]!)).toContain('socks');
});

describe('history', () => {
  const worn = (days: number, garmentIds: string[]) => ({
    date: new Date(Date.UTC(2026, 11, 17 - days)).toISOString().slice(0, 10), garmentIds,
  });
  const many = [...tiny, garment('tee3', 'tshirt'), garment('tee4', 'tshirt'), garment('beanie', 'beanie')];
  const none = { worn: [], passed: [], rejected: [] };
  const [best] = suggest(input(many, weather(2))).outfits;
  const all = (request: SuggestInput) => suggest(request).outfits.map((plan) => coreKey(ids(plan), many));
  const bestKey = coreKey(ids(best!), many);

  test('rests a worn combination for 14 days, with or without the beanie', () => {
    const garmentIds = bestKey.split(' ');
    const ask = (days: number) => input(many, weather(2), { count: 40, history: { ...none, worn: [worn(days, garmentIds)] } });
    expect(all(ask(13))).not.toContain(bestKey);
    expect(all(ask(14))).toContain(bestKey);
  });

  test('brings a worn combination back when there is almost nothing else, but never a rejected one', () => {
    const every = all(input(tiny, weather(2), { count: 40 })).map((key) => key.split(' '));
    const history = { ...none, worn: every.map((garmentIds) => worn(3, garmentIds)) };
    expect(suggest(input(tiny, weather(2), { history })).outfits).toHaveLength(4);
    const rejected = every.map((garmentIds) => worn(50, garmentIds));
    const { outfits, problem } = suggest(input(tiny, weather(2), { history: { ...history, rejected } }));
    expect(outfits).toEqual([]);
    expect(problem).toEqual({ kind: 'exhausted' });
  });

  test('only prefers others over a passed combination', () => {
    const garmentIds = bestKey.split(' ');
    const ask = (count: number) => input(many, weather(2), { count, history: { ...none, passed: [worn(1, garmentIds)] } });
    expect(all(ask(40))).toContain(bestKey);
    expect(all(ask(1))).not.toContain(bestKey);
  });

  test('rejecting a combination does not lower the score of its garments', () => {
    const history = { ...none, rejected: [worn(1, ids(best!))] };
    const plans = suggest(input(many, weather(2), { history, count: 40 })).outfits;
    const before = suggest(input(many, weather(2), { count: 40 })).outfits;
    for (const plan of plans) {
      const same = before.find((other) => coreKey(ids(other), many) === coreKey(ids(plan), many));
      expect(plan.breakdown.taste).toBeCloseTo(same!.breakdown.taste);
    }
  });

  test('keeps the last place for something rarely worn', () => {
    const regular = ['tee1', 'hoodie', 'jacket', 'jeans', 'shoes'];
    const history = { ...none, worn: [20, 22, 24, 26, 28].map((days) => worn(days, [...regular, 'chinos', 'tee2', 'tee3'])) };
    const { outfits } = suggest(input(many, weather(2), { history }));
    const rare = outfits.filter((plan) => plan.rare);
    expect(rare).toHaveLength(1);
    expect(ids(rare[0]!)).toContain('tee4');
  });
});

test('prefers a rainproof jacket and insists on rainproof shoes', () => {
  const wet = [...tiny, garment('boots', 'shoes', { rainOk: true }), garment('shell', 'jacket', { rainOk: true })];
  const { outfits } = suggest(input(wet, weather(4, { wet: true }), { count: 3 }));
  expect(outfits.every((plan) => ids(plan).includes('boots'))).toBe(true);
  expect(ids(outfits[0]!)).toContain('shell');
});

test('handles 300 garments quickly', () => {
  const garments = randomWardrobe(5, 300);
  suggest(input(garments, weather(0)));
  for (const feels of [-10, 2, 12, 20, 30]) {
    const start = performance.now();
    const { outfits } = suggest(input(garments, weather(feels, { date: '2026-10-01' }), { count: 5 }));
    const took = performance.now() - start;
    if (process.env.TIMINGS) console.log(feels, took);
    expect(outfits).toHaveLength(5);
    // Generous, for a busy machine. It takes about a tenth of this.
    expect(took).toBeLessThan(400);
  }
});
