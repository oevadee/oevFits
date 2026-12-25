import { describe, expect, it } from 'vitest';

import { suggest } from '../../outfits/engine';
import { garment, input, random, weather } from '../../outfits/engine/testing';
import type { Garment } from '../../wardrobe/types';

import { examplesOf, type Offer } from '../examples';
import { describe as say, featuresOf, type Feature } from '../features';
import { EMPTY_MODEL, habitsOf, styleOf, train, whyOf, type TasteModel } from '../model';
import { replay } from '../replay';

const NAVY = '#1b2a4a';
const BEIGE = '#d8c8a8';
const RED = '#c0262d';
const GREEN = '#2e8b3a';
const colour = (hex: string) => ({ colors: [{ hex, share: 1 }] });

/** 0..1, 0.5 when nothing is known: how much the model likes these features, without its bias. */
function predict({ weights }: TasteModel, features: readonly Feature[]): number {
  const z = features.reduce((sum, feature) => sum + (weights.get(feature) ?? 0), 0);
  return 1 / (1 + Math.exp(-z));
}

describe('features', () => {
  it('names colours, kinds, patterns and contrast of what can be seen', () => {
    const features = featuresOf([
      garment('t', 'tshirt', colour(RED)),
      garment('s', 'sweater', colour(NAVY)),
      garment('p', 'pants', colour(BEIGE)),
      garment('k', 'socks', { ...colour(GREEN), pattern: 'pattern' }),
    ]);
    // The T-shirt under the sweater and the socks are not seen.
    expect(features).not.toContain('col:red');
    expect(features).not.toContain('col:green');
    expect(features).toEqual(expect.arrayContaining([
      'cat:sweater', 'cat:pants', 'with:pants+sweater', 'col:navy', 'col:beige', 'cols:beige+navy', 'ncol:2',
      'busy:0', 'contrast:high',
    ]));
    expect(say('cols:beige+navy')).toBe('beige with navy');
    expect(say('with:pants+sweater')).toBe('pants with sweaters');
    expect(say('busy:2')).toBe('mixing patterns');
  });
});

/** A small wardrobe in navy, beige, red and green, so that colours can be told apart. */
function wardrobe(prefix: string): Garment[] {
  return [
    garment(`${prefix}navy-tee`, 'tshirt', colour(NAVY)), garment(`${prefix}red-tee`, 'tshirt', colour(RED)),
    garment(`${prefix}beige-pants`, 'pants', colour(BEIGE)), garment(`${prefix}green-pants`, 'pants', colour(GREEN)),
    garment(`${prefix}shoes`, 'shoes', colour('#ffffff')),
  ];
}

/**
 * A person who wears navy with beige whenever they can and says "Not for me" to red with green.
 * Each day offers every top with every bottom.
 */
function history(days: number, clothes = wardrobe('')) {
  const garments = new Map(clothes.map((g) => [g.id, g]));
  const offers: Offer[] = [];
  const { next } = random(7);
  const tops = clothes.filter(({ category }) => category === 'tshirt');
  const bottoms = clothes.filter(({ category }) => category === 'pants');
  for (let day = 0; day < days; day += 1) {
    const date = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
    for (const top of tops) {
      for (const bottom of bottoms) {
        const ids = [top.id, bottom.id, clothes.at(-1)!.id];
        const loved = top.id.endsWith('navy-tee') && bottom.id.endsWith('beige-pants');
        const hated = top.id.endsWith('red-tee') && bottom.id.endsWith('green-pants');
        offers.push({
          id: `${date}-${top.id}-${bottom.id}`, date, garmentIds: ids, outcome: loved ? 'chosen' : hated ? 'rejected' : 'shown',
          // What the app thought before: random, so that only the model can find the favourite.
          score: next(), taste: 0.6,
        });
      }
    }
  }
  return { offers, garments, ratings: new Map<string, number>() };
}

describe('the model', () => {
  it('knows nothing without history, and changes nothing then', () => {
    expect(train([])).toBe(EMPTY_MODEL);
    expect(styleOf(EMPTY_MODEL)).toBeNull();
    expect(whyOf(EMPTY_MODEL, wardrobe(''))).toBeNull();
    expect(predict(EMPTY_MODEL, ['cols:beige+navy'])).toBe(0.5);
  });

  it('learns navy with beige, and carries it over to clothes it has never seen', () => {
    const model = train(examplesOf(history(20)));
    const fresh = wardrobe('new-');
    const [navyTee, redTee, beigePants, greenPants, shoes] = fresh as [Garment, Garment, Garment, Garment, Garment];
    const loved = predict(model, featuresOf([navyTee, beigePants, shoes]));
    const hated = predict(model, featuresOf([redTee, greenPants, shoes]));
    expect(loved).toBeGreaterThan(0.7);
    expect(hated).toBeLessThan(0.3);
    expect(whyOf(model, [navyTee, beigePants, shoes])).toMatch(/^you tend to like (beige with navy|navy|beige)/);
    expect(habitsOf(model).likes.length).toBeGreaterThan(0);
    expect(habitsOf(model).dislikes.length).toBeGreaterThan(0);
  });

  it('is trusted more as history grows, and never fully', () => {
    const few = train(examplesOf(history(2)));
    const many = train(examplesOf(history(60)));
    expect(few.trust).toBeGreaterThan(0);
    expect(many.trust).toBeGreaterThan(few.trust);
    expect(many.trust).toBeLessThan(0.8);
  });

  it('follows ratings: a bad rating is a no, even when worn', () => {
    const data = history(10);
    const ratings = new Map(data.offers.filter(({ outcome }) => outcome === 'chosen').map(({ id }) => [id, 0]));
    const model = train(examplesOf({ ...data, ratings }));
    const [navyTee, , beigePants, , shoes] = wardrobe('x') as Garment[];
    expect(predict(model, featuresOf([navyTee!, beigePants!, shoes!]))).toBeLessThan(0.5);
  });

  it('trains in milliseconds on a year of history', () => {
    const examples = examplesOf(history(365));
    const start = performance.now();
    train(examples);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe('in the engine', () => {
  it('puts the learned favourite first among outfits that suit the day equally', () => {
    const clothes = wardrobe('');
    const day = weather(22);
    const plain = suggest(input(clothes, day, { count: 4 }));
    const model = train(examplesOf(history(30)));
    const styled = suggest(input(clothes, day, { count: 4, style: styleOf(model) }));
    const first = styled.outfits[0]!.items.map(({ garmentId }) => garmentId);
    expect(first).toEqual(expect.arrayContaining(['navy-tee', 'beige-pants']));
    expect(styled.outfits).toHaveLength(plain.outfits.length);
    expect(styled.outfits[0]!.breakdown.taste).toBeGreaterThan(plain.outfits[0]!.breakdown.taste - 1e-9);
  });
});

describe('replay', () => {
  it('ranks the worn outfit in the top 3 more often than the app did', () => {
    const result = replay(history(30));
    expect(result.days).toBe(29);
    expect(result.after).toBeGreaterThan(result.before);
    expect(result.after).toBeGreaterThanOrEqual(25);
  });
});
