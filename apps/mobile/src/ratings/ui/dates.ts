import { daysBetween } from '@oevfits/core/outfits/engine';

/** 'Today', 'Yesterday' or 'Monday, 14 December', with the year when it is another one. */
export function dateInWords(date: string, today: string): string {
  const days = daysBetween(date, today);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  // Noon, so that no time zone moves it to another day.
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long',
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
  });
}

const PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/** Links can hold anything. */
export const isDate = (value: unknown): value is string =>
  typeof value === 'string' && PATTERN.test(value) && !Number.isNaN(Date.parse(value));
