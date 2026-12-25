import { garment } from '@oevfits/core/wardrobe/browse/testing/fixtures';

import { pageAt, pagesFor, pageToShow } from '../pager';

const order = ['a', 'b', 'c'];
const all = order.map((id) => garment(id));

test.each([
  [0, 0], [194, 0], [196, 1], [780, 2],
  [-60, 0], // bouncing at the start
  [900, 2], // bouncing at the end
])('offset %d is page %d', (offset, page) => {
  expect(pageAt(offset, 390, 3)).toBe(page);
});

test('an empty or unmeasured list is on page 0', () => {
  expect(pageAt(100, 390, 0)).toBe(0);
  expect(pageAt(100, 0, 3)).toBe(0);
});

test('keeps the opening order and shows current details', () => {
  const fresh = [garment('c'), garment('a', { status: 'laundry' }), garment('b'), garment('new')];
  const pages = pagesFor(order, fresh, false);
  expect(pages.map((page) => page.id)).toEqual(order);
  expect(pages[0]?.status).toBe('laundry');
});

test('drops deleted garments, and archived ones unless asked for', () => {
  const garments = [garment('a'), garment('b', { status: 'archived' })];
  expect(pagesFor(order, garments, false).map((page) => page.id)).toEqual(['a']);
  expect(pagesFor(order, garments, true).map((page) => page.id)).toEqual(['a', 'b']);
});

test('moves to the next garment, then to the previous one, then to none', () => {
  const without = (...gone: string[]) => all.filter((page) => !gone.includes(page.id));
  expect(pageToShow(order, all, 'b')).toBe('b');
  expect(pageToShow(order, without('b'), 'b')).toBe('c');
  expect(pageToShow(order, without('c'), 'c')).toBe('b');
  expect(pageToShow(order, without('b', 'c'), 'b')).toBe('a');
  expect(pageToShow(order, [], 'b')).toBeNull();
});
