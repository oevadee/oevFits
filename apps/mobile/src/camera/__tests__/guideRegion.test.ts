import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { FRAME_RATIO } from '@oevfits/core/wardrobe/framing';
import type { CutoutInstance } from 'garment-cutout';

import { guideArea, guideRegionInPhoto, pickInstances } from '../guideRegion';

const object = (
  id: number,
  [x, y, width, height]: [number, number, number, number],
  coverage = width * height * 0.8,
): CutoutInstance => ({ id, bounds: { x, y, width, height }, coverage, maskUri: '' });

describe('guideRegionInPhoto', () => {
  test('is the category frame within the centred area', () => {
    const region = guideRegionInPhoto(3000, 4000, 'shoes');
    const { frame } = CATEGORY_INFO.shoes;
    // At 3:4 the area is 3000 x 3750, with 125 px above and below.
    expect(region.x).toBeCloseTo(frame.x);
    expect(region.width).toBeCloseTo(frame.width);
    expect(region.y * 4000).toBeCloseTo(125 + frame.y * 3750);
    expect(region.height * 4000).toBeCloseTo(frame.height * 3750);
  });

  test('matches what the preview shows, at any size', () => {
    const preview = guideArea(390, 520);
    const { frame } = CATEGORY_INFO.pants;
    const region = guideRegionInPhoto(4284, 5712, 'pants');
    expect(region.x).toBeCloseTo((preview.left + frame.x * preview.width) / 390);
    expect(region.y).toBeCloseTo((preview.top + frame.y * preview.height) / 520);
    expect(region.height).toBeCloseTo((frame.height * preview.height) / 520);
  });

  test('keeps its proportions and stays inside landscape photos', () => {
    const region = guideRegionInPhoto(4000, 3000, 'tshirt');
    const { frame } = CATEGORY_INFO.tshirt;
    const ratio = (region.width * 4000) / (region.height * 3000);
    expect(ratio).toBeCloseTo((frame.width / frame.height) * FRAME_RATIO);
    expect(region.x + region.width / 2).toBeCloseTo(0.5);
    expect(region.y).toBeGreaterThanOrEqual(0);
    expect(region.y + region.height).toBeLessThanOrEqual(1);
  });

  test('falls back to the whole photo for an unusable size', () => {
    expect(guideRegionInPhoto(0, 0, 'hat')).toEqual({ x: 0, y: 0, width: 1, height: 1, maxObjects: 1 });
  });
});

describe('pickInstances', () => {
  const tshirt = guideRegionInPhoto(3000, 4000, 'tshirt');
  const shoes = guideRegionInPhoto(3000, 4000, 'shoes');
  const left = object(1, [0.2, 0.25, 0.25, 0.5], 0.1);
  const right = object(2, [0.55, 0.25, 0.25, 0.5], 0.11);

  test('picks the garment in the guide over a larger object next to it', () => {
    const garment = object(3, [0.2, 0.2, 0.6, 0.6], 0.2);
    const floor = object(4, [0, 0, 0.1, 1], 0.5);
    expect(pickInstances([floor, garment], tshirt)).toEqual([3]);
  });

  test('picks both shoes, whatever their order', () => {
    expect(pickInstances([left, right], shoes)).toEqual([2, 1]);
    expect(pickInstances([right, left], shoes)).toEqual(pickInstances([left, right], shoes));
  });

  test('picks both socks', () => {
    expect(pickInstances([left, right], guideRegionInPhoto(3000, 4000, 'socks'))).toEqual([2, 1]);
  });

  test('picks one shoe when the pair was detected as one object', () => {
    const pair = object(1, [0.2, 0.2, 0.6, 0.6], 0.25);
    const box = object(2, [0.4, 0.4, 0.2, 0.1], 0.02);
    expect(pickInstances([pair, box], shoes)).toEqual([1]);
  });

  test('never picks more than two shoes, or more than one of anything else', () => {
    const third = object(3, [0.4, 0.4, 0.2, 0.4], 0.09);
    expect(pickInstances([left, right, third], shoes)).toHaveLength(2);
    expect(pickInstances([left, right], tshirt)).toHaveLength(1);
  });

  test('ignores tiny objects inside the guide', () => {
    const button = object(1, [0.5, 0.5, 0.02, 0.02]);
    const garment = object(2, [0, 0, 0.3, 0.3]);
    expect(pickInstances([button, garment], tshirt)).toEqual([2]);
  });

  test('falls back to the largest object', () => {
    const small = object(1, [0, 0, 0.05, 0.1]);
    const large = object(2, [0, 0, 0.1, 1]);
    expect(pickInstances([small, large], shoes)).toEqual([2]);
    expect(pickInstances([], shoes)).toEqual([]);
  });

  test('keeps a garment that is larger than the guide', () => {
    expect(pickInstances([object(5, [0, 0, 1, 1], 0.6)], tshirt)).toEqual([5]);
  });
});
