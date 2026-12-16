import type { CutoutInstance } from 'garment-cutout';

import { chooseObjects } from './selection';

const object = (id: number, coverage: number, x: number, y: number, size = 0.3): CutoutInstance => ({
  id, coverage, bounds: { x, y, width: size, height: size }, maskUri: '',
});
const photo = (...instances: CutoutInstance[]) => ({ width: 1500, height: 2000, instances });

const shirt = object(1, 0.3, 0.2, 0.25, 0.6);

it('goes straight on with a single object, wherever it is', () => {
  expect(chooseObjects(photo(object(4, 0.1, 0, 0)), 'camera', 'tshirt')).toEqual({ selected: [4], certain: true });
  expect(chooseObjects(photo(shirt), 'library', 'tshirt')).toEqual({ selected: [1], certain: true });
});

it('leaves out small things and things outside the guide without asking', () => {
  const button = object(2, 0.01, 0.4, 0.4, 0.1);
  const rug = object(3, 0.2, 0, 0.9, 0.1);
  expect(chooseObjects(photo(shirt, button, rug), 'camera', 'tshirt')).toEqual({ selected: [1], certain: true });
});

it('asks when a second large object is in the guide', () => {
  const other = object(2, 0.15, 0.35, 0.35);
  expect(chooseObjects(photo(shirt, other), 'camera', 'tshirt')).toEqual({ selected: [1], certain: false });
});

it('asks when the best object is not in the guide', () => {
  const result = chooseObjects(photo(object(1, 0.02, 0, 0, 0.1), object(2, 0.01, 0.9, 0.95, 0.05)), 'camera', 'tshirt');
  expect(result).toEqual({ selected: [1], certain: false });
});

it('takes both shoes as one pair', () => {
  const pair = photo(object(1, 0.12, 0.2, 0.35), object(2, 0.11, 0.5, 0.35));
  expect(chooseObjects(pair, 'camera', 'shoes')).toEqual({ selected: [1, 2], certain: true });
});

it('always asks about several objects in a library photo', () => {
  expect(chooseObjects(photo(shirt, object(2, 0.01, 0, 0)), 'library', 'tshirt')).toEqual({ selected: [1, 2], certain: false });
});

it('handles a photo without objects', () => {
  expect(chooseObjects(photo(), 'camera', 'tshirt').selected).toEqual([]);
});
