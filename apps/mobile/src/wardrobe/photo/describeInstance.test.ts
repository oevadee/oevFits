import { describeInstance } from './describeInstance';

it('describes where an object is', () => {
  const at = (x: number, y: number, coverage = 0.2) =>
    describeInstance({ id: 1, maskUri: '', coverage, bounds: { x, y, width: 0.2, height: 0.2 } });
  expect(at(0, 0)).toBe('top left, 20% of the photo');
  expect(at(0.4, 0.4, 0.001)).toBe('centre, 1% of the photo');
});
