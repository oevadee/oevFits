import { describe, expect, it, test } from 'vitest';

import { pairKey } from '../../../ratings/types';
import type { DayWeather } from '../../../weather/types';
import { CATEGORY_INFO } from '../../../wardrobe/categories';
import type { Garment } from '../../../wardrobe/types';

import { OUTFIT_SLOTS, type OutfitPlan, type SuggestInput } from '../../types';
import { lookKey } from '../look';
import { inSeason, isFreezing, layersFor, showsLegs } from '../rules';
import { suggest } from '../suggest';
import { garment, input, random, randomWardrobe, weather } from '../testing';
import { cloOf, isEnough, MAX_OVER, MAX_UNDER, NEAR_LIMIT, targetClo, totalClo } from '../warmth';

const ids = (plan: OutfitPlan) => plan.items.map(({ garmentId }) => garmentId);
const look = (garmentIds: string[], garments: Garment[]) =>
  lookKey(garmentIds, (id) => garments.find((g) => g.id === id)?.category);

/** True when the outfit is warm enough without its mid or outer layer. */
const needless = (worn: Garment[], target: number, wet: boolean, needs = { mid: false, outer: false }) =>
  worn.some((g) => {
    const { slot } = CATEGORY_INFO[g.category];
    const layer = (slot === 'mid' && !needs.mid) || (slot === 'outer' && !needs.outer && !(wet && g.rainOk));
    return layer && isEnough(totalClo(worn) - cloOf(g), target);
  });

/** The layers that every outfit has on this day, because there is one to wear. */
function needsOf(garments: Garment[], day: DayWeather) {
  const has = (slot: string) => garments.some((g) => CATEGORY_INFO[g.category].slot === slot && inSeason(g, day));
  const cold = layersFor(day);
  return { mid: cold.mid && has('mid'), outer: cold.outer && has('outer') };
}

/** Every valid combination without socks, headwear and bags, the slow and simple way. */
function everyCore({ garments, weather: day }: SuggestInput): Garment[][] {
  const of = (slot: string) => garments.filter((g) => CATEGORY_INFO[g.category].slot === slot);
  const fits = (g: Garment) => inSeason(g, day);
  let shoes = of('shoes').filter(fits);
  if (day.wet && shoes.some((g) => g.rainOk)) shoes = shoes.filter((g) => g.rainOk);
  const bottoms = of('bottom').filter((g) => fits(g) && (g.category !== 'shorts' || day.feelsHigh >= 18));
  const needs = needsOf(garments, day);
  const result: Garment[][] = [];
  // A dress takes the place of a base and a bottom. Only a T-shirt or a top may be out of season, under a layer.
  for (const body of [...of('base'), ...of('dress').filter(fits)])
    for (const mid of [...(needs.mid ? [] : [null]), ...of('mid').filter(fits)])
      for (const outer of [...(needs.outer ? [] : [null]), ...of('outer').filter(fits)])
        if (fits(body) || mid || outer)
          for (const bottom of CATEGORY_INFO[body.category].slot === 'dress' ? [null] : bottoms)
            for (const shoe of shoes) result.push([body, mid, outer, bottom, shoe].filter((g) => g !== null));
  return result.filter((worn) => !needless(worn, targetClo(day.feelsDay), day.wet, needs));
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
    const target = targetClo(feels);
    const cores = everyCore(request);
    const clos = cores.map(totalClo);

    expect(outfits.length).toBeLessThanOrEqual(request.count);
    if (outfits.length < request.count) expect(problem).not.toBeNull();
    else expect(problem).toBeNull();
    if (cores.length === 0) expect(problem?.kind).toBe('missing');
    else expect(problem?.kind).not.toBe('missing');
    expect(new Set(outfits.map((plan) => ids(plan).join())).size).toBe(outfits.length);
    const looks = outfits.map((plan) => look(ids(plan), garments));
    // Exactly these never come back. The same clothes with another beanie or T-shirt may.
    const keys = outfits.map((plan) => ids(plan).sort().join());
    for (const banned of [...rejected, ...exclude]) expect(keys).not.toContain([...banned].sort().join());

    for (const plan of outfits) {
      const worn = ids(plan).map((id) => garments.find((g) => g.id === id)!);
      const slots = plan.items.map(({ slot }) => slot);
      const fail = (rule: string) => `${rule} ${context}`;
      expect(slots).toEqual(OUTFIT_SLOTS.filter((slot) => slots.includes(slot)));
      expect(slots).toEqual(worn.map((g) => CATEGORY_INFO[g.category].slot));
      const inDress = slots.includes('dress');
      for (const slot of inDress ? (['shoes'] as const) : (['base', 'bottom', 'shoes'] as const)) expect(slots).toContain(slot);
      if (inDress) expect(slots.filter((slot) => slot === 'base' || slot === 'bottom')).toEqual([]);
      const layered = slots.includes('mid') || slots.includes('outer');
      const slotOf = (g: Garment) => CATEGORY_INFO[g.category].slot;
      const tightsThere = garments.some((g) => g.category === 'tights' && inSeason(g, day));
      for (const g of worn) {
        const tee = slotOf(g) === 'base' && layered;
        expect([fail('season'), inSeason(g, day) || tee]).toEqual([fail('season'), true]);
        if (g.category === 'shorts') expect(day.feelsHigh).toBeGreaterThanOrEqual(18);
        if (slotOf(g) === 'socks') expect(worn.some(({ category }) => showsLegs(category))).toBe(true);
        if (g.category === 'tights') {
          expect([fail('tights'), worn.some(({ category }) => category === 'skirt' || category === 'dress') && feels < 15])
            .toEqual([fail('tights'), true]);
        }
        if (g.category === 'socks' && feels < 15 && tightsThere) {
          expect([fail('tights first'), worn.some(({ category }) => category === 'shorts')]).toEqual([fail('tights first'), true]);
        }
        if (g.category === 'beanie') expect(feels).toBeLessThanOrEqual(6);
        if (g.category === 'hat') expect(feels >= 12 && !day.wet).toBe(true);
        if (slotOf(g) === 'shoes' && day.wet && garments.some((s) => slotOf(s) === 'shoes' && s.rainOk && inSeason(s, day)))
          expect(g.rainOk).toBe(true);
      }
      // Layers and pants must suit the day. With the T-shirts (or dresses) and shoes there are, they can.
      const body = inDress ? 'dress' : 'base';
      const small = garments.filter((g) => [body, 'shoes'].includes(slotOf(g)) && (slotOf(g) === 'base' || inSeason(g, day)));
      const main = worn.filter((g) => !['base', 'dress', 'shoes', 'socks', 'head', 'bag'].includes(slotOf(g)));
      const dressed = (pick: (...clo: number[]) => number): Garment[] => [
        ...main,
        ...([body, 'shoes'] as const).map((slot) => {
          const options = small.filter((g) => slotOf(g) === slot);
          const best = pick(...options.map(cloOf));
          return options.find((g) => cloOf(g) === best)!;
        }),
      ];
      const atLeast = totalClo(dressed(Math.min));
      const needs = needsOf(garments, day);
      expect([fail('needless layer'), needless(dressed(Math.min), target, day.wet, needs)]).toEqual([fail('needless layer'), false]);
      if (feels <= 6 && garments.some((h) => h.category === 'beanie' && inSeason(h, day))) expect([fail('beanie'), slots.includes('head')]).toEqual([fail('beanie'), true]);
      if (needs.mid) expect([fail('mid'), slots.includes('mid')]).toEqual([fail('mid'), true]);
      if (needs.outer) expect([fail('outer'), slots.includes('outer')]).toEqual([fail('outer'), true]);
      // Tights and a beanie add at most 0.21.
      const atMost = totalClo(dressed(Math.max)) + 0.21;
      // When even the warmest clothes are light, close to the warmest will do. Without a layer in
      // between a freezing day is light too, though the clothes there are may be enough on paper.
      const enough = Math.min(Math.max(...clos) - NEAR_LIMIT, target - MAX_UNDER);
      if (tooLight && (!(isFreezing(day) && !needs.mid) || atMost < target - MAX_UNDER)) expect([fail('warmest'), atMost >= enough - 1e-6]).toEqual([fail('warmest'), true]);
      else expect([fail('cold'), atMost >= target - MAX_UNDER - 1e-6]).toEqual([fail('cold'), true]);
      if (atLeast > target + MAX_OVER + 1e-6) {
        const lighter = clos.filter((c) => c >= target - MAX_UNDER && c <= target + MAX_OVER);
        expect([fail('hot'), lighter.length]).toEqual([fail('hot'), 0]);
      }
      expect(plan.score).toBeGreaterThan(0);
      expect(plan.score).toBeLessThanOrEqual(1);
    }
    if (new Set(looks).size < looks.length) {
      // A look came back with another T-shirt underneath, so there was no other look left.
      // On a light day, tights under a skirt may make it warmer than pants.
      const legwear = (core: Garment[]) => {
        const legs = core.find((g) => showsLegs(g.category))?.category;
        if (!legs) return 0;
        const tights = legs !== 'shorts' && feels < 15;
        const options = garments.filter((g) => g.category === (tights ? 'tights' : 'socks') && inSeason(g, day));
        return Math.max(0, ...options.map(cloOf));
      };
      const warmestCore = Math.max(...cores.map((core) => totalClo(core) + legwear(core)));
      const possible = cores
        .filter((core) => {
          const clo = totalClo(core);
          return tooLight ? clo + legwear(core) >= warmestCore - 0.01 : clo >= target - MAX_UNDER && clo <= target + MAX_OVER;
        })
        .map((core) => look(core.map((g) => g.id), garments))
        .filter((key) => ![...rejected, ...exclude].some((banned) => look(banned, garments) === key));
      expect([context, looks]).toEqual([context, expect.arrayContaining(possible)]);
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

test('never only a T-shirt and a jacket in the cold, however thick the jacket is', () => {
  const clothes = [
    garment('tee', 'tshirt'), garment('hoodie', 'hoodie'), garment('parka', 'jacket', { warmth: 5 }),
    garment('jeans', 'pants'), garment('chinos', 'pants'), garment('boots', 'shoes'),
  ];
  for (const feels of [-10, 1, 5, 7]) {
    const { outfits } = suggest(input(clothes, weather(feels)));
    expect(outfits.length).toBeGreaterThan(0);
    for (const plan of outfits) expect(ids(plan)).toEqual(expect.arrayContaining(['tee', 'hoodie', 'parka']));
  }
  // With the hoodie in the laundry there is nothing better, and then it says so.
  const without = suggest(input(clothes.filter(({ id }) => id !== 'hoodie'), weather(1)));
  expect(without.outfits.length).toBeGreaterThan(0);
  expect(without.tooLight).toBe(true);
});

test('always a beanie in the cold, also over the warmest clothes of the owner, and a cap only now and then', () => {
  const owned = [
    garment('tee1', 'tshirt', { warmth: 2 }), garment('tee2', 'tshirt', { warmth: 2 }), garment('hoodie', 'hoodie', { warmth: 4 }),
    garment('jacket', 'jacket', { warmth: 5 }), garment('pants', 'pants', { warmth: 3 }), garment('shoes1', 'shoes', { warmth: 3 }),
    garment('shoes2', 'shoes', { warmth: 4 }), garment('beanie1', 'beanie', { warmth: 4 }), garment('beanie2', 'beanie', { warmth: 5 }),
    garment('cap', 'hat'),
  ];
  const headsAt = (feels: number, date = '2026-12-17') =>
    suggest(input(owned, weather(feels, { date }))).outfits.map((plan) => plan.items.find(({ slot }) => slot === 'head')?.garmentId);
  for (const feels of [-10, 0, 3, 6]) {
    const heads = headsAt(feels);
    expect(heads).toHaveLength(4);
    // Both take turns.
    expect(new Set(heads)).toEqual(new Set(['beanie1', 'beanie2']));
  }
  expect(headsAt(8)).toEqual(headsAt(8).map(() => undefined));
  const summer = headsAt(24, '2026-07-10');
  expect(summer).toContain('cap');
  expect(summer).toContain(undefined);
});

test('T-shirts work in December, under a layer as long as there is one', () => {
  const { outfits } = suggest(input(tiny, weather(2, { date: '2026-12-17' })));
  expect(outfits.every(({ items }) => items.some(({ slot }) => slot === 'mid' || slot === 'outer'))).toBe(true);
  const bare = tiny.filter(({ category }) => category !== 'hoodie' && category !== 'jacket');
  // T-shirts are for all year. With nothing to put over them, it says that they are light.
  expect(suggest(input(bare, weather(2)))).toMatchObject({ problem: null, tooLight: true });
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
  const many = [...tiny, garment('tee3', 'tshirt'), garment('tee4', 'tshirt'), garment('beanie', 'beanie'),
    garment('cords', 'pants'), garment('joggers', 'pants')];
  const none = { worn: [], passed: [], rejected: [] };
  const [best] = suggest(input(many, weather(2))).outfits;
  const all = (request: SuggestInput) => suggest(request).outfits.map((plan) => look(ids(plan), many));
  const bestKey = look(ids(best!), many);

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
    const rejected = suggest(input(tiny, weather(2), { count: 1000 })).outfits.map((plan) => worn(50, ids(plan)));
    const { outfits, problem } = suggest(input(tiny, weather(2), { history: { ...history, rejected } }));
    expect(outfits).toEqual([]);
    expect(problem).toEqual({ kind: 'rejected' });
    const exclude = rejected.map(({ garmentIds }) => garmentIds);
    expect(suggest(input(tiny, weather(2), { exclude })).problem).toEqual({ kind: 'exhausted' });
  });

  test('offers a new T-shirt under the same hoodie, and then stops', () => {
    const few = [garment('tee', 'tshirt'), garment('hoodie', 'hoodie'), garment('jeans', 'pants'), garment('shoes', 'shoes')];
    const exclude = suggest(input(few, weather(2))).outfits.map(ids);
    expect(exclude).toHaveLength(1);
    const more = [...few, garment('new', 'tshirt')];
    const { outfits } = suggest(input(more, weather(2), { exclude, added: ['new'] }));
    expect(outfits.map(ids)).toEqual([expect.arrayContaining(['new', 'hoodie'])]);
    const after = suggest(input(more, weather(2), { exclude: [...exclude, ...outfits.map(ids)] }));
    expect(after).toMatchObject({ outfits: [], problem: { kind: 'exhausted' } });
  });

  test.each(['tshirt', 'hoodie', 'pants', 'shoes'] as const)('shows a new %s on the first tap, also in a large wardrobe', (category) => {
    for (const feels of [2, 10]) {
      const large = (['tshirt', 'hoodie', 'pants', 'shoes'] as const).flatMap((kind) =>
        Array.from({ length: 20 }, (_, i) => garment(`${kind}${i}`, kind, { seasons: [] })));
      const exclude = suggest(input(large, weather(feels))).outfits.map(ids);
      const garments = [...large, garment('zz', category, { seasons: [] })];
      const { outfits } = suggest(input(garments, weather(feels), { exclude, added: ['zz'] }));
      expect(ids(outfits[0]!)).toContain('zz');
    }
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
      const same = before.find((other) => look(ids(other), many) === look(ids(plan), many));
      expect(plan.breakdown.taste).toBeCloseTo(same!.breakdown.taste);
    }
  });

  test('keeps the last place for something rarely worn', () => {
    const regular = ['tee1', 'hoodie', 'jacket', 'jeans', 'shoes'];
    const history = { ...none, worn: [20, 22, 24, 26, 28].map((days) => worn(days, [...regular, 'chinos', 'cords', 'joggers', 'tee2', 'tee3'])) };
    const { outfits } = suggest(input(many, weather(2), { history }));
    const rare = outfits.filter((plan) => plan.rare);
    expect(rare).toHaveLength(1);
    expect(ids(rare[0]!)).toContain('tee4');
  });
});

test('being new does not make up for being cold, with the clothes of the owner', () => {
  const owned = [
    garment('tee', 'tshirt', { seasons: [] }), garment('hoodie', 'hoodie', { seasons: [] }), garment('pants', 'pants', { seasons: [] }),
    garment('shoes1', 'shoes', { seasons: [] }), garment('shoes2', 'shoes', { seasons: [] }),
    garment('parka', 'jacket', { warmth: 4, seasons: [] }),
  ];
  const warm = (plan: OutfitPlan) => ['parka', 'hoodie'].every((id) => ids(plan).includes(id));
  const history: SuggestInput['history'] = { worn: [], passed: [], rejected: [] };
  for (let day = 0; day < 10; day++) {
    const date = new Date(Date.UTC(2026, 11, 17 + day)).toISOString().slice(0, 10);
    for (const warmthOffset of [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.4]) {
      const { outfits } = suggest(input(owned, weather(1, { date }), { history, warmthOffset }));
      const order = outfits.map(warm);
      expect([day, warmthOffset, order]).toEqual([day, warmthOffset, [...order].sort((a, b) => Number(b) - Number(a))]);
      expect(order[0]).toBe(true);
    }
    const [first] = suggest(input(owned, weather(1, { date }), { history, warmthOffset: 0.15 })).outfits;
    history.worn.unshift({ date, garmentIds: ids(first!) });
  }
  // The two pairs of shoes still take turns.
  const shoes = history.worn.map(({ garmentIds }) => garmentIds.find((id) => id.startsWith('shoes')));
  shoes.slice(1).forEach((id, index) => expect(id).not.toBe(shoes[index]));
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
  const { chance, next } = random(5);
  const pairs = Object.fromEntries(
    garments.flatMap((a, i) => garments.slice(i + 1).flatMap((b) => (chance(0.1) ? [[pairKey(a.id, b.id), next()]] : []))),
  );
  for (const feels of [-10, 2, 12, 20, 30]) {
    const start = performance.now();
    const { outfits } = suggest(input(garments, weather(feels, { date: '2026-10-01' }), { count: 5, pairs }));
    const took = performance.now() - start;
    if (process.env.TIMINGS) console.log(feels, took);
    expect(outfits).toHaveLength(5);
    // Generous, for a busy machine. It takes about a tenth of this.
    expect(took).toBeLessThan(400);
  }
});

describe('day after day', () => {
  const wardrobe = [
    ...['white', 'black', 'grey', 'green'].map((id) => garment(id, 'tshirt')),
    garment('hoodie', 'hoodie'), garment('parka', 'jacket', { warmth: 4 }), garment('coat', 'jacket', { warmth: 3 }),
    garment('jeans', 'pants'), garment('chinos', 'pants'),
    garment('boots', 'shoes', { rainOk: true }), garment('runners', 'shoes'),
  ];
  const seen = (plan: OutfitPlan) => look(ids(plan), wardrobe);

  test.each([2, -3, 6])('shows every look that suits the day before one comes back, at %i degrees', (feels) => {
    const target = targetClo(feels);
    const inside = everyCore(input(wardrobe, weather(feels)))
      .filter((core) => totalClo(core) >= target - MAX_UNDER && totalClo(core) <= target + MAX_OVER);
    const suited = inside.filter((core) => totalClo(core) >= target - 0.25);
    const possible = new Set(
      (suited.length > 0 ? suited : inside)
        .map((core) => look(core.map((g) => g.id), wardrobe)),
    ).size;
    const history: SuggestInput['history'] = { worn: [], passed: [], rejected: [] };
    const worn: string[] = [];
    for (let day = 0; day < 14; day++) {
      const date = new Date(Date.UTC(2026, 11, 1 + day)).toISOString().slice(0, 10);
      const { outfits } = suggest(input(wardrobe, weather(feels, { date }), { history }));
      worn.push(seen(outfits[0]!));
      history.worn.unshift({ date, garmentIds: ids(outfits[0]!) });
      history.passed.unshift(...outfits.slice(1).map((plan) => ({ date, garmentIds: ids(plan) })));
    }
    const first = Math.min(possible, 14);
    expect(new Set(worn.slice(0, first)).size).toBe(first);
    worn.slice(1).forEach((key, index) => expect(key).not.toBe(worn[index]));
  });

  const slots = (feels: number, patch = {}) =>
    suggest(input(wardrobe, weather(feels, patch))).outfits.map(({ items }) => items.map(({ slot }) => slot));
  const has = (feels: number, slot: string, patch = {}) => slots(feels, patch).map((list) => list.includes(slot as never));

  test('dresses for the temperature, not for the calendar', () => {
    for (const feels of [-8, 0]) {
      expect(has(feels, 'mid')).not.toContain(false);
      expect(has(feels, 'outer')).not.toContain(false);
    }
    for (const plan of suggest(input(wardrobe, weather(5, { wet: true }))).outfits) expect(ids(plan)).toContain('boots');
    // One layer at 12 degrees, and none when it is warm, even in December.
    for (const list of slots(12)) expect(list.filter((slot) => slot === 'mid' || slot === 'outer')).toHaveLength(1);
    for (const feels of [20, 29]) {
      expect(slots(feels)).toHaveLength(4);
      for (const list of slots(feels)) expect(list).toEqual(['base', 'bottom', 'shoes']);
    }
    const july = slots(10, { date: '2026-07-10' });
    expect(july).toHaveLength(4);
    for (const list of july) expect(list.some((slot) => slot === 'mid' || slot === 'outer')).toBe(true);
  });
});

describe('occasions', () => {
  const work = { occasions: ['work' as const] };
  const clothes = [
    garment('shirt', 'tshirt', work), garment('tee', 'tshirt'), garment('chinos', 'pants', work), garment('jeans', 'pants'),
    garment('loafers', 'shoes', work), garment('sneakers', 'shoes', { occasions: ['sport', 'everyday'] }),
  ];
  const day = weather(22, { date: '2026-07-10' });

  it('All uses every garment, tagged or not', () => {
    const seen = new Set(suggest(input(clothes, day, { count: 100 })).outfits.flatMap(ids));
    expect(seen).toEqual(new Set(clothes.map(({ id }) => id)));
  });

  it('an occasion uses only the clothes tagged with it, untagged ones left out', () => {
    const { outfits } = suggest(input(clothes, day, { count: 100, occasion: 'work' }));
    expect(outfits.map(ids)).toEqual([['shirt', 'chinos', 'loafers']]);
  });

  it('a locked garment is worn whatever the occasion', () => {
    const { outfits } = suggest(input(clothes, day, { count: 100, occasion: 'work', locked: ['jeans'] }));
    expect(outfits.map(ids)).toEqual([['shirt', 'jeans', 'loafers']]);
  });

  it('says what has no tag for the occasion yet', () => {
    expect(suggest(input(clothes, day, { occasion: 'sport' })).problem).toEqual({ kind: 'missing', needs: ['base', 'bottom'] });
    expect(suggest(input(clothes, day, { occasion: 'formal' })).problem).toEqual({ kind: 'missing', needs: ['base', 'bottom', 'shoes'] });
  });
});
