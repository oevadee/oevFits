import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { createChanges } from '@/db/changes';

/** From here on most of the day has been lived in the outfit. */
const HOUR = 17;

const { subscribe, notify } = createChanges();
let reminded: string | null = null;

/** The reminder asked for a rating, so from now on Today offers it too, whatever the time. */
export function openedFromReminder(date: string): void {
  reminded = date;
  notify();
}

const isLate = () => new Date().getHours() >= HOUR;

/** Whether Today offers to rate the outfit of `date`, which is today. */
export function useRatingTime(date: string): boolean {
  const asked = useSyncExternalStore(subscribe, () => reminded) === date;
  const [late, setLate] = useState(isLate);
  useEffect(() => {
    const update = () => setLate(isLate());
    update();
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), HOUR);
    const wait = start.getTime() - now.getTime();
    const timer = wait > 0 ? setTimeout(update, wait + 1000) : undefined;
    // Timers stand still while the app is in the background.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [date]);
  return asked || late;
}
