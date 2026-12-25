import { expect, test } from 'vitest';

import { missingLine } from './words';

test('says what there is nothing to match', () => {
  expect(missingLine([])).toBeNull();
  expect(missingLine(['heels'])).toBe('No heels to match.');
  expect(missingLine(['dress', 'handbag'])).toBe('No dress or handbag to match.');
  expect(missingLine(['tshirt', 'flats', 'hat'])).toBe('No T-shirt, flats or hat to match.');
});
