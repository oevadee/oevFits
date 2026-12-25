import { dayNumber } from '@oevfits/core/outfits/engine';
import type { RatingInput, WornDay } from '@oevfits/core/ratings/types';


/** 'YYYY-MM' of a 'YYYY-MM-DD'. */
export const monthOf = (date: string): string => date.slice(0, 7);

/** The month `count` months after 'YYYY-MM', or before with a negative count. */
export function addMonths(month: string, count: number): string {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + count;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** 'December 2026'. */
export const monthTitle = (month: string): string =>
  new Date(`${month}-15T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

/** '19 December', for a day of the calendar. */
export const dayTitle = (date: string): string =>
  new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

/**
 * The weeks of a month, Monday first, as dates. Days of the months around it are null, so every
 * week has seven places.
 */
export function weeksOf(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const days = dayNumber(`${addMonths(month, 1)}-01`) - dayNumber(first);
  // 1970-01-01 was a Thursday, so day 0 is 3 places after Monday.
  const lead = (((dayNumber(first) + 3) % 7) + 7) % 7;
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, day) => `${month}-${String(day + 1).padStart(2, '0')}`),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

/** Look, feel and comfort together, out of 5, to one decimal. */
export const scoreOf = (rating: RatingInput): number =>
  Math.round(((rating.look + rating.feel + rating.comfort) / 3) * 10) / 10;

/** '4.3', or '5' for a whole number. */
export const scoreText = (score: number): string => (Number.isInteger(score) ? String(score) : score.toFixed(1));

/**
 * Days in a row with an outfit, up to today. A streak still counts while today has none yet, as
 * the day is not over. `days` is newest first.
 */
export function streakOf(days: readonly Pick<WornDay, 'date'>[], today: string): number {
  const worn = new Set(days.map(({ date }) => dayNumber(date)));
  let day = dayNumber(today);
  if (!worn.has(day)) day -= 1;
  let streak = 0;
  while (worn.has(day)) {
    streak += 1;
    day -= 1;
  }
  return streak;
}

export type MonthStats = { worn: number; average: number | null };

/** How many days of the month had an outfit, and the average score of those that were rated. */
export function statsOf(days: readonly WornDay[]): MonthStats {
  const scores = days.flatMap(({ rating }) => (rating ? [scoreOf(rating)] : []));
  const average = scores.length > 0 ? Math.round((scores.reduce((sum, score) => sum + score, 0) / scores.length) * 10) / 10 : null;
  return { worn: days.length, average };
}
