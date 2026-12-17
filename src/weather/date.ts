import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** YYYY-MM-DD on the phone's calendar. */
export function calendarDate(now: Date = new Date()): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** Today, also after midnight and when the app comes back the next morning. */
export function useCalendarDate(): string {
  const [date, setDate] = useState(() => calendarDate());
  useEffect(() => {
    const update = () => setDate(calendarDate());
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(update, midnight.getTime() - now.getTime() + 1000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [date]);
  return date;
}
