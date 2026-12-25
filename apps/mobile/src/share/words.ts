import type { DayWeather } from '@oevfits/core/weather/types';

import { describeFeels, describeRain } from '@/weather';

/** 'Friday, 18 December', with the year when it is not this one. Never 'Today': the picture outlives the day. */
export function cardDate(date: string, today: string): string {
  // Noon, so that no time zone moves it to another day.
  const day = new Date(`${date}T12:00:00`);
  const part = (options: Intl.DateTimeFormatOptions) => day.toLocaleDateString('en-GB', options);
  // In parts, as the comma after the weekday differs between iOS and Node.
  const year = date.slice(0, 4) === today.slice(0, 4) ? '' : ` ${date.slice(0, 4)}`;
  return `${part({ weekday: 'long' })}, ${part({ day: 'numeric', month: 'long' })}${year}`;
}

/** 'Feels like 3° · Dry', or nothing when the day has no weather. */
export const cardWeather = (weather: DayWeather | null | undefined): string | null =>
  weather ? `${describeFeels(weather)} \u00B7 ${describeRain(weather)}` : null;
