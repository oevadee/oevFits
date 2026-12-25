import type { WornDay } from '@oevfits/core/ratings/types';

import { addMonths, monthTitle, scoreOf, scoreText, statsOf, streakOf, weeksOf } from './month';

const day = (date: string, scores?: [number, number, number]): WornDay =>
  ({
    date,
    rating: scores ? { look: scores[0], feel: scores[1], comfort: scores[2], warmth: 'right', note: '' } : null,
  }) as unknown as WornDay;

test('moves between months across a year', () => {
  expect(addMonths('2026-12', 1)).toBe('2027-01');
  expect(addMonths('2026-01', -1)).toBe('2025-12');
  expect(addMonths('2026-05', -17)).toBe('2024-12');
});

test('names the month', () => {
  expect(monthTitle('2026-12')).toBe('December 2026');
});

test('lays out a month in weeks that start on Monday', () => {
  // 1 December 2026 is a Tuesday, the 31st a Thursday.
  const weeks = weeksOf('2026-12');
  expect(weeks).toHaveLength(5);
  expect(weeks[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  expect(weeks[4]).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null]);
  // February 2027 starts on a Monday and fills exactly four weeks.
  expect(weeksOf('2027-02')).toHaveLength(4);
  expect(weeksOf('2027-02')[0]![0]).toBe('2027-02-01');
});

test('scores a rating out of 5', () => {
  expect(scoreOf(day('2026-12-01', [4, 5, 4]).rating!)).toBe(4.3);
  expect(scoreText(4)).toBe('4');
  expect(scoreText(4.3)).toBe('4.3');
});

test('counts the month and averages only rated days', () => {
  expect(statsOf([day('2026-12-02', [5, 5, 5]), day('2026-12-01', [3, 3, 3]), day('2026-12-03')])).toEqual({
    worn: 3,
    average: 4,
  });
  expect(statsOf([day('2026-12-03')])).toEqual({ worn: 1, average: null });
});

test('a streak runs up to today, and still counts before today is chosen', () => {
  const days = [day('2026-12-19'), day('2026-12-18'), day('2026-12-17'), day('2026-12-15')];
  expect(streakOf(days, '2026-12-20')).toBe(3);
  expect(streakOf([day('2026-12-20'), ...days], '2026-12-20')).toBe(4);
  expect(streakOf(days, '2026-12-21')).toBe(0);
});
