import { expect, test } from 'vitest';

import { fitted, padded, visibleBounds } from './cutoutGeometry';

function alphaImage(width: number, height: number, alpha: (x: number, y: number) => number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) pixels[(y * width + x) * 4 + 3] = alpha(x, y);
  return pixels;
}

test('visibleBounds trims to the visible pixels and ignores the faint haze', () => {
  const pixels = alphaImage(10, 8, (x, y) => (x >= 2 && x <= 6 && y >= 3 && y <= 4 ? 255 : 11));
  expect(visibleBounds(pixels, 10, 8)).toEqual({ x: 2, y: 3, width: 5, height: 2 });
});

test('visibleBounds counts alpha 12 as visible and gives null for an empty mask', () => {
  expect(visibleBounds(alphaImage(3, 3, (x, y) => (x === 1 && y === 2 ? 12 : 0)), 3, 3)).toEqual({ x: 1, y: 2, width: 1, height: 1 });
  expect(visibleBounds(alphaImage(3, 3, () => 0), 3, 3)).toBeNull();
});

test('padded scales the longest side down to maxSize and never up', () => {
  expect(padded(2400, 1200, 0, 1200)).toMatchObject({ width: 1200, height: 600, drawX: 0, drawY: 0 });
  expect(padded(300, 150, 0, 1200)).toMatchObject({ width: 300, height: 150, drawWidth: 300 });
});

test('padded centres the image in its margin', () => {
  const placement = padded(100, 50, 0.1, 1000);
  expect(placement).toMatchObject({ width: 120, height: 70, drawX: 10, drawY: 10, drawWidth: 100, drawHeight: 50 });
});

test('fitted keeps the aspect and the size at least 1', () => {
  expect(fitted(4032, 3024, 2048)).toEqual({ width: 2048, height: 1536 });
  expect(fitted(1000, 1, 100)).toEqual({ width: 100, height: 1 });
  expect(fitted(800, 600, 2048)).toEqual({ width: 800, height: 600 });
});
