import { studioLight } from '@oevfits/core/wardrobe/photo/studioLight';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';


const WIDTH = 330;
const HEIGHT = 400;
type Rgb = [number, number, number];

const FABRIC: Rgb = [96, 64, 136];
const PRINT: Rgb = [214, 200, 180];
/** The shadow of whoever holds the phone. */
const inShadow = (x: number, y: number) => x > 190 && y > 270;
const inPrint = (x: number, y: number) => x > 110 && x < 200 && y > 90 && y < 200;
const inGarment = (x: number, y: number) => x > 30 && x < 300 && y > 20 && y < 380;

/** Integers only, so that tests/studioLight.swift in the native module can draw exactly the same shirt. */
function shirt(): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const at = (y * WIDTH + x) * 4;
      const color = inPrint(x, y) ? PRINT : FABRIC;
      const light = Math.floor((inShadow(x, y) ? 55 : 100) - y / 20);
      const noise = ((x * 7 + y * 13) % 5) - 2;
      for (let c = 0; c < 3; c++) pixels[at + c] = Math.floor((color[c]! * light) / 100) + noise;
      pixels[at + 3] = inGarment(x, y) ? 255 : 0;
    }
  }
  return pixels;
}

/** One run serves most tests, because it takes a while under Jest. */
const lit = shirt();
beforeAll(() => studioLight(lit, WIDTH, HEIGHT));

const at = (pixels: Uint8ClampedArray, x: number, y: number) => [...pixels.slice((y * WIDTH + x) * 4, (y * WIDTH + x) * 4 + 4)];
const brightness = ([r = 0, g = 0, b = 0]: number[]) => (r + g + b) / 3;

test('lifts a hard shadow to the light of the fabric around it', () => {
  const before = shirt();
  expect(brightness(at(before, 250, 320)) / brightness(at(before, 100, 320))).toBeLessThan(0.5);
  expect(brightness(at(lit, 250, 320)) / brightness(at(lit, 100, 320))).toBeGreaterThan(0.88);
});

test('keeps the colours of a print', () => {
  const [r = 0, g = 0, b = 0] = at(lit, 150, 150);
  expect(r / b).toBeCloseTo(PRINT[0] / PRINT[2], 1);
  expect(g / b).toBeCloseTo(PRINT[1] / PRINT[2], 1);
});

test('strength only scales the light', () => {
  const [none, half] = [0, 0.5].map((strength) => {
    const pixels = shirt();
    studioLight(pixels, WIDTH, HEIGHT, strength);
    return brightness(at(pixels, 250, 320));
  });
  expect(Math.abs(none! - brightness(at(shirt(), 250, 320)))).toBeLessThanOrEqual(1);
  expect(half!).toBeGreaterThan(none!);
  expect(brightness(at(lit, 250, 320))).toBeGreaterThan(half!);
});

test('leaves the light of bold stripes alone, which look like shadows', () => {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let i = 0; i < WIDTH * HEIGHT; i++) pixels.set([...(Math.floor(i / WIDTH / 25) % 2 ? [220, 220, 220] : [60, 60, 60]), 255], i * 4);
  studioLight(pixels, WIDTH, HEIGHT);
  const ratio = brightness(at(pixels, 150, 187)) / brightness(at(pixels, 150, 212));
  expect(Math.max(ratio, 1 / ratio)).toBeGreaterThan(3);
});

test('survives an empty and a tiny image', () => {
  const empty = new Uint8ClampedArray(40 * 40 * 4);
  studioLight(empty, 40, 40);
  expect(empty.every((value) => value === 0)).toBe(true);
  studioLight(new Uint8ClampedArray(4).fill(255), 1, 1);
});

/** The Swift version must give the same results: `x y r g b a` per line. */
test('matches the results the iPhone version is checked against', () => {
  const golden = readFileSync(join(__dirname, '../../../modules/garment-cutout/tests/studioLight.golden.txt'), 'utf8').trim().split('\n');
  expect(golden.length).toBeGreaterThan(50);
  for (const line of golden) {
    const [x = 0, y = 0, ...expected] = line.split(' ').map(Number);
    const actual = at(lit, x, y);
    expected.forEach((value, c) => expect(Math.abs(value - actual[c]!)).toBeLessThanOrEqual(2));
  }
});
