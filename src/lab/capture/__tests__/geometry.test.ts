import { containRect, touchToImage } from '../geometry';

const box = { width: 300, height: 300 };

it('centres a portrait image with bars left and right', () => {
  expect(containRect(box, { width: 100, height: 200 })).toEqual({ x: 75, y: 0, width: 150, height: 300 });
});

it('centres a landscape image with bars above and below', () => {
  expect(containRect(box, { width: 200, height: 100 })).toEqual({ x: 0, y: 75, width: 300, height: 150 });
});

it('maps touches to image units', () => {
  const portrait = { width: 100, height: 200 };
  expect(touchToImage({ x: 150, y: 150 }, box, portrait)).toEqual({ x: 0.5, y: 0.5 });
  expect(touchToImage({ x: 75, y: 300 }, box, portrait)).toEqual({ x: 0, y: 1 });
});

it('ignores touches on the bars and before layout', () => {
  expect(touchToImage({ x: 40, y: 150 }, box, { width: 100, height: 200 })).toBeNull();
  expect(touchToImage({ x: 0, y: 0 }, { width: 0, height: 0 }, box)).toBeNull();
});
