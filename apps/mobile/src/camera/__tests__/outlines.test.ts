import { CATEGORIES } from '@oevfits/core/wardrobe/types';

import { OUTLINES } from '../outlines';

/** Extent of a path of absolute M, L, C and Z commands, by sampling its curves. */
function extent(path: string) {
  const tokens = path.match(/[A-Za-z]|-?[\d.]+/g) ?? [];
  const xs: number[] = [];
  const ys: number[] = [];
  let at: [number, number] = [0, 0];
  for (let i = 0; i < tokens.length; ) {
    const command = tokens[i++]!;
    if (command === 'Z') continue;
    if (!'MLC'.includes(command)) throw new Error(`Unexpected '${command}' in '${path}'`);
    const count = command === 'C' ? 6 : 2;
    const n = tokens.slice(i, i + count).map(Number);
    if (n.length < count || n.some(Number.isNaN)) throw new Error(`Bad numbers after ${command} in '${path}'`);
    i += count;
    const end: [number, number] = [n[count - 2]!, n[count - 1]!];
    for (let step = 0; command === 'C' && step < 100; step++) {
      const t = step / 100;
      const bezier = (a: number, b: number, c: number, d: number) =>
        (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d;
      xs.push(bezier(at[0], n[0]!, n[2]!, end[0]));
      ys.push(bezier(at[1], n[1]!, n[3]!, end[1]));
    }
    xs.push(end[0]);
    ys.push(end[1]);
    at = end;
  }
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

describe.each(CATEGORIES)('%s outline', (category) => {
  const { width, height, shift, whole, shape, detail } = OUTLINES[category];

  test('touches its box on every side, like a trimmed cutout', () => {
    const { left, right, top, bottom } = extent(shape);
    expect(Math.abs(left)).toBeLessThan(0.5);
    expect(Math.abs(top)).toBeLessThan(0.5);
    expect(Math.abs(bottom - height)).toBeLessThan(0.5);
    // The second sock is a copy, so it has to end at the right side.
    if (shift !== undefined) {
      expect(right).toBeLessThan(shift);
      expect(Math.abs(shift + right - width)).toBeLessThan(0.5);
      return;
    }
    // Everything that is not drawn whole meets its mirror image in the middle.
    if (whole) expect(Math.abs(right - width)).toBeLessThan(0.5);
    else expect(right).toBeCloseTo(width / 2);
  });

  test('keeps its details inside the box', () => {
    if (!detail) return;
    const { left, right, top, bottom } = extent(detail);
    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(whole ? width : width / 2);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(bottom).toBeLessThanOrEqual(height);
  });
});
