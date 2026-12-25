import { expect, test } from 'vitest';

import { extractColors } from './colorExtraction';

/** An RGBA image of `width` × `height`, filled by `paint(x, y)` with [r, g, b, a]. */
function image(width: number, height: number, paint: (x: number, y: number) => number[]): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) pixels.set(paint(x, y), (y * width + x) * 4);
  return pixels;
}

const NAVY = [40, 70, 140, 255];
const RED = [200, 30, 40, 255];
const CLEAR = [0, 0, 0, 0];

test('one solid colour comes back as itself with all the share', () => {
  const pixels = image(20, 20, () => NAVY);
  expect(extractColors(pixels, 20, 20)).toEqual([{ hex: '#28468C', share: 1 }]);
});

test('two colours come back largest first, with shares that add up to 1', () => {
  // 3/4 navy, 1/4 red, on a clear background that is ignored.
  const pixels = image(40, 40, (x, y) => (x < 4 || y < 4 ? CLEAR : x < 31 ? NAVY : RED));
  const colors = extractColors(pixels, 40, 40);
  expect(colors.map((color) => color.hex)).toEqual(['#28468C', '#C81E28']);
  expect(colors[0]!.share).toBeGreaterThan(0.7);
  expect(colors[0]!.share + colors[1]!.share).toBeCloseTo(1);
});

test('the same colour in shade and light counts as one colour', () => {
  const pixels = image(20, 20, (x) => (x < 10 ? [40, 70, 140, 255] : [46, 78, 150, 255]));
  expect(extractColors(pixels, 20, 20)).toHaveLength(1);
});

test('a speck under 8% is left out', () => {
  const pixels = image(20, 20, (x, y) => (x < 3 && y < 3 ? RED : NAVY));
  expect(extractColors(pixels, 20, 20).map((color) => color.hex)).toEqual(['#28468C']);
});

test('soft edges are skipped, but a garment that is all edge still gets its colour', () => {
  const strap = image(3, 10, (x) => (x === 1 ? RED : CLEAR));
  expect(extractColors(strap, 3, 10)).toEqual([{ hex: '#C81E28', share: 1 }]);
});

test('nothing visible, or a bad size, gives no colours', () => {
  expect(extractColors(image(5, 5, () => CLEAR), 5, 5)).toEqual([]);
  expect(extractColors(new Uint8ClampedArray(4), 5, 5)).toEqual([]);
  expect(extractColors(image(5, 5, () => NAVY), 5, 5, 0)).toEqual([]);
});

test('gives at most maxColors', () => {
  const pixels = image(30, 30, (x) => (x < 10 ? NAVY : x < 20 ? RED : [240, 220, 60, 255]));
  expect(extractColors(pixels, 30, 30, 2)).toHaveLength(2);
  expect(extractColors(pixels, 30, 30)).toHaveLength(3);
});
