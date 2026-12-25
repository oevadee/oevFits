import { expect, it } from 'vitest';

import type { Category, Garment, Pattern } from '../../../wardrobe/types';

import { colourGap, stealTheLook, type LookPiece } from '../steal';
import { garment } from '../testing';

const NAVY = '#1F2A44';
const BLACK = '#111111';
const WHITE = '#F4F4F4';
const RED = '#C0392B';
const BEIGE = '#D8C3A5';
const BLUE_DENIM = '#3B5B8C';

const colour = (hex: string) => [{ hex, share: 1 }];
const piece = (category: Category, hex: string, patch: Partial<LookPiece> = {}): LookPiece => ({
  category, colors: colour(hex), pattern: 'solid' as Pattern, warmth: 2, ...patch,
});
const own = (id: string, category: Category, hex: string, patch: Partial<Garment> = {}) =>
  garment(id, category, { colors: colour(hex), warmth: 2, pattern: 'solid', ...patch });
const ids = (outfit: { items: { garmentId: string }[] }) => outfit.items.map(({ garmentId }) => garmentId);

const wardrobe = [
  own('white-tee', 'tshirt', WHITE), own('black-tee', 'tshirt', BLACK), own('red-tee', 'tshirt', RED),
  own('navy-hoodie', 'hoodie', NAVY), own('beige-sweater', 'sweater', BEIGE),
  own('jeans', 'pants', BLUE_DENIM), own('black-pants', 'pants', BLACK),
  own('white-shoes', 'shoes', WHITE), own('black-boots', 'boots', BLACK),
];

const look = [
  piece('tshirt', WHITE), piece('hoodie', NAVY), piece('pants', BLUE_DENIM), piece('shoes', WHITE),
];

it('picks the same kind of garment in the nearest colour', () => {
  const { outfits, missing } = stealTheLook({ look, garments: wardrobe });
  expect(missing).toEqual([]);
  expect(ids(outfits[0]!)).toEqual(['navy-hoodie', 'white-tee', 'jeans', 'white-shoes']);
  expect(outfits[0]!.items.map(({ slot }) => slot)).toEqual(['mid', 'base', 'bottom', 'shoes']);
  expect(outfits[0]!.matches.every(({ kind }) => kind === 'same')).toBe(true);
  expect(outfits[0]!.closeness).toBeCloseTo(1, 5);
});

it('the next outfits change the least they can, and never repeat', () => {
  const { outfits } = stealTheLook({ look, garments: wardrobe, count: 4 });
  expect(outfits).toHaveLength(4);
  const keys = outfits.map((outfit) => ids(outfit).sort().join(' '));
  expect(new Set(keys).size).toBe(4);
  for (let i = 1; i < outfits.length; i++) expect(outfits[i]!.closeness).toBeLessThanOrEqual(outfits[i - 1]!.closeness);
  // Second best swaps one garment for a close one: black pants for jeans, or the tee.
  expect(ids(outfits[1]!).filter((id) => !ids(outfits[0]!).includes(id))).toHaveLength(1);
});

it('"Try another" leaves out what was shown', () => {
  const first = stealTheLook({ look, garments: wardrobe, count: 1 }).outfits[0]!;
  const next = stealTheLook({ look, garments: wardrobe, count: 1, exclude: [ids(first)] }).outfits[0]!;
  expect(ids(next)).not.toEqual(ids(first));
  expect(next).toEqual(stealTheLook({ look, garments: wardrobe, count: 2 }).outfits[1]);
});

it('same category wins over a closer colour in the same slot', () => {
  const { outfits } = stealTheLook({ look: [piece('hoodie', BEIGE)], garments: wardrobe });
  // A navy hoodie, not the beige sweater.
  expect(ids(outfits[0]!)).toEqual(['navy-hoodie']);
  expect(ids(outfits[1]!)).toEqual(['beige-sweater']);
  expect(outfits[1]!.matches[0]!.kind).toBe('slot');
});

it('falls back to the same slot when there is no such category', () => {
  const { outfits } = stealTheLook({ look: [piece('cardigan', BEIGE)], garments: wardrobe });
  expect(ids(outfits[0]!)).toEqual(['beige-sweater']);
  expect(outfits[0]!.matches[0]).toMatchObject({ kind: 'slot', garmentId: 'beige-sweater' });
  expect(outfits[0]!.closeness).toBeLessThan(1);
});

it('the same pattern breaks a tie in colour', () => {
  const striped = [own('plain', 'tshirt', WHITE), own('striped', 'tshirt', WHITE, { pattern: 'pattern' })];
  const { outfits } = stealTheLook({ look: [piece('tshirt', WHITE, { pattern: 'pattern' })], garments: striped });
  expect(ids(outfits[0]!)).toEqual(['striped']);
});

it('says what is missing and builds the rest', () => {
  const withBag = [...look, piece('handbag', BLACK)];
  const { outfits, missing } = stealTheLook({ look: withBag, garments: wardrobe });
  expect(missing).toEqual(['handbag']);
  expect(ids(outfits[0]!)).toEqual(['navy-hoodie', 'white-tee', 'jeans', 'white-shoes']);
  expect(outfits[0]!.matches.find(({ kind }) => kind === 'missing')).toEqual({
    piece: 4, garmentId: null, kind: 'missing', closeness: 0,
  });
  expect(outfits[0]!.closeness).toBeCloseTo(0.8, 5);
});

it('heels with no shoes in the look are matched by your shoes', () => {
  const { outfits, missing } = stealTheLook({ look: [piece('heels', BLACK)], garments: wardrobe });
  expect(missing).toEqual([]);
  expect(ids(outfits[0]!)).toEqual(['black-boots']);
});

it('wears what is locked in, whatever the look has in that slot', () => {
  const { outfits } = stealTheLook({ look, garments: wardrobe, locked: ['red-tee'], count: 3 });
  for (const outfit of outfits) {
    expect(ids(outfit)).toContain('red-tee');
    expect(ids(outfit)).not.toContain('white-tee');
  }
  expect(outfits[0]!.matches[0]).toEqual({ piece: 0, garmentId: 'red-tee', kind: 'locked', closeness: 1 });
});

it('a locked garment in a slot the look does not have is still worn', () => {
  const cap = own('cap', 'hat', BLACK);
  const { outfits } = stealTheLook({ look, garments: [...wardrobe, cap], locked: ['cap'] });
  expect(ids(outfits[0]!)[0]).toBe('cap');
  expect(outfits[0]!.closeness).toBeCloseTo(1, 5);
});

it('a locked dress stands in for the top and the bottom of the look', () => {
  const dress = own('dress', 'dress', NAVY);
  const { outfits } = stealTheLook({ look, garments: [...wardrobe, dress], locked: ['dress'] });
  expect(ids(outfits[0]!)).toEqual(['navy-hoodie', 'dress', 'white-shoes']);
  expect(outfits[0]!.matches.filter(({ kind }) => kind === 'locked').map(({ piece }) => piece)).toEqual([0, 2]);
});

it('a dress is matched by a dress, or by a top and a skirt', () => {
  const dressLook = [piece('dress', RED), piece('heels', BLACK)];
  const skirt = own('red-skirt', 'skirt', RED);
  const withDress = stealTheLook({ look: dressLook, garments: [...wardrobe, skirt, own('red-dress', 'dress', RED)] });
  expect(ids(withDress.outfits[0]!)).toEqual(['red-dress', 'black-boots']);

  const split = stealTheLook({ look: dressLook, garments: [...wardrobe, skirt] });
  expect(split.missing).toEqual([]);
  expect(ids(split.outfits[0]!)).toEqual(['red-tee', 'red-skirt', 'black-boots']);
  expect(split.outfits[0]!.matches.filter(({ kind }) => kind === 'split').map(({ piece }) => piece)).toEqual([0, 0]);
});

it('a dress look with a locked top gets only a bottom', () => {
  const skirt = own('red-skirt', 'skirt', RED);
  const garments = [...wardrobe, skirt, own('red-dress', 'dress', RED)];
  const { outfits } = stealTheLook({ look: [piece('dress', RED)], garments, locked: ['black-tee'] });
  expect(ids(outfits[0]!)).toEqual(['black-tee', 'red-skirt']);
});

it('uses only available clothes in categories that are switched on', () => {
  const garments = wardrobe.map((item) => (item.id === 'white-tee' ? { ...item, status: 'laundry' as const } : item));
  expect(ids(stealTheLook({ look: [piece('tshirt', WHITE)], garments }).outfits[0]!)).not.toContain('white-tee');

  const { outfits, missing } = stealTheLook({
    look: [piece('boots', BLACK)], garments: wardrobe, categories: ['tshirt', 'shoes'],
  });
  expect(ids(outfits[0]!)).toEqual(['white-shoes']);
  expect(missing).toEqual([]);
  expect(stealTheLook({ look: [piece('boots', BLACK)], garments: wardrobe, categories: ['tshirt'] }).missing)
    .toEqual(['boots']);
});

it('nothing to match gives no outfits', () => {
  expect(stealTheLook({ look: [], garments: wardrobe })).toEqual({ outfits: [], missing: [] });
  expect(stealTheLook({ look, garments: [] })).toEqual({ outfits: [], missing: ['tshirt', 'hoodie', 'pants', 'shoes'] });
});

it('is deterministic whatever order the wardrobe comes in', () => {
  const a = stealTheLook({ look, garments: wardrobe, count: 5 });
  const b = stealTheLook({ look, garments: [...wardrobe].reverse(), count: 5 });
  expect(b).toEqual(a);
});

it('measures colour distance in OKLab', () => {
  expect(colourGap(colour(NAVY), colour(NAVY))).toBe(0);
  expect(colourGap(colour(NAVY), colour(BLACK))).toBeLessThan(colourGap(colour(NAVY), colour(WHITE)));
  expect(colourGap(colour(BLACK), colour(WHITE))).toBeGreaterThan(0.7);
  // A white tee with a small black print is closer to a white tee than to a black one.
  const printed = [{ hex: WHITE, share: 0.8 }, { hex: BLACK, share: 0.2 }];
  expect(colourGap(printed, colour(WHITE))).toBeLessThan(colourGap(printed, colour(BLACK)));
});
