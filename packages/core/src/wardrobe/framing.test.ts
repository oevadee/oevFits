import { expect, it } from 'vitest';

import { CATEGORY_INFO } from './categories';
import { FRAME_RATIO, placeInFrame } from './framing';
import { CATEGORIES } from './types';

const area = 400;

it('gives every garment of a category the same shared edge and centre', () => {
  for (const category of CATEGORIES) {
    const { frame } = CATEGORY_INFO[category];
    const placed = [[900, 1200], [1200, 900], [1000, 1000]].map(([width, height]) =>
      placeInFrame({ width: width!, height: height! }, frame, area),
    );
    const edge = placed.map((p) => p.top + p.height * { top: 0, center: 0.5, bottom: 1 }[frame.anchor]);
    const centre = placed.map((p) => p.left + p.width / 2);
    for (const value of edge) expect(value).toBeCloseTo(edge[0]!, 5);
    for (const value of centre) expect(value).toBeCloseTo(area / 2, 5);
  }
});

it('keeps proportions and stays inside the area', () => {
  for (const category of CATEGORIES) {
    const p = placeInFrame({ width: 300, height: 1200 }, CATEGORY_INFO[category].frame, area);
    expect(p.width / p.height).toBeCloseTo(0.25, 5);
    expect(p.left).toBeGreaterThanOrEqual(0);
    expect(p.top + p.height).toBeLessThanOrEqual(area / FRAME_RATIO);
  }
});
