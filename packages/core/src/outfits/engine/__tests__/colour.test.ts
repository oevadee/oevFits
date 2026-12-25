import { expect, test } from 'vitest';

import { colourScore, isNeutral, toneOf, toOklch } from '../colour';
import { targetClo } from '../warmth';

const tone = (hex: string) => toneOf([{ hex, share: 1 }]);
const black = tone('#111111');
const white = tone('#F4F4F4');
const score = (...hexes: string[]) => colourScore(hexes.map(tone), black, black);

test('converts to OKLCH', () => {
  const red = toOklch('#FF0000')!;
  expect(red.l).toBeCloseTo(0.628, 2);
  expect(red.c).toBeCloseTo(0.258, 2);
  expect(red.h).toBeCloseTo(29.2, 0);
  expect(isNeutral(toOklch('#808080')!)).toBe(true);
  expect(toOklch('red')).toBeNull();
});

test('a small logo leaves a garment neutral', () => {
  const black90 = { hex: '#111111', share: 0.9 };
  expect(toneOf([black90, { hex: '#FF0000', share: 0.1 }]).hue).toBeNull();
  expect(toneOf([{ hex: '#111111', share: 0.5 }, { hex: '#FF0000', share: 0.5 }]).hue).toBeCloseTo(29.2, 0);
  expect(toneOf([])).toEqual({ hue: null, lightness: null });
});

test('follows the colour rules', () => {
  expect(score('#111111', '#808080')).toBe(0.9);
  expect(score('#111111', '#FF0000')).toBe(0.9);
  expect(score('#FF0000', '#C03020')).toBe(0.85);
  expect(score('#0000FF', '#FF9900')).toBe(0.75);
  expect(score('#FF0000', '#00AA00')).toBe(0.6);
  expect(score('#FF0000', '#DDCC00')).toBe(0.5);
  expect(colourScore([black, white], white, black)).toBe(1);
});

test('asks for more clothes when it is colder, within limits', () => {
  expect(targetClo(2)).toBeCloseTo(1.7, 1);
  expect(targetClo(-30)).toBe(2.5);
  expect(targetClo(35)).toBe(0.25);
  expect(targetClo(35, 0.2)).toBeCloseTo(0.45);
});
