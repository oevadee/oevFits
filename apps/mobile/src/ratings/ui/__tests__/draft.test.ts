import { complete, draftOf, isChanged } from '../draft';
import { dateInWords, isDate } from '../dates';
import { rated } from '../testing';

jest.mock('@/outfits/today/testing', () => ({ storage: { subscribeOutfits: () => {} }, stored: () => [] }));

test('needs all three scores and the warmth, but no note', () => {
  expect(complete(draftOf(null))).toBeNull();
  const full = { look: 1, feel: 2, comfort: 3, warmth: 'cold', note: ' ' } as const;
  for (const field of ['look', 'feel', 'comfort', 'warmth'] as const) {
    expect(complete({ ...full, [field]: undefined })).toBeNull();
  }
  expect(complete(full)).toEqual({ ...full, note: '' });
});

test('knows when there is something to lose', () => {
  const saved = draftOf(rated({ note: 'Nice' }));
  expect(isChanged(saved, saved)).toBe(false);
  expect(isChanged({ ...saved, note: 'Nice ' }, saved)).toBe(false);
  expect(isChanged({ ...saved, look: 1 }, saved)).toBe(true);
  expect(isChanged({ note: '', look: 3 }, draftOf(null))).toBe(true);
});

test('says dates in words', () => {
  expect(dateInWords('2026-12-17', '2026-12-17')).toBe('Today');
  expect(dateInWords('2026-12-31', '2027-01-01')).toBe('Yesterday');
  expect(dateInWords('2026-12-14', '2026-12-17')).toMatch(/^Monday,? 14 December$/);
  expect(dateInWords('2025-12-14', '2026-12-17')).toMatch(/2025$/);
  expect([isDate('2026-12-17'), isDate('2026-13-45'), isDate('x'), isDate(undefined)]).toEqual([true, false, false, false]);
});
