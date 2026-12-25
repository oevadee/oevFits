import { SchedulableTriggerInputTypes, type SchedulableNotificationTriggerInput } from 'expo-notifications';

import { calendarDate } from '@/weather';

import type { ReminderSettings, Time } from './settings';

/** Where a tap leads. Travels inside the notification, so it must stay plain data. */
export type Target = { to: 'today' } | { to: 'rate'; date: string };

export type PlannedReminder = {
  /** Scheduling the same one again replaces it, so there are never two. */
  id: string;
  /** Shows on the lock screen, so nothing personal. */
  title: string;
  target: Target;
  /** 'H:MM', to see whether the time has changed. */
  at: string;
  trigger: SchedulableNotificationTriggerInput;
};

/** Marks our own, also those that an earlier version of the app scheduled. */
export const ID_PREFIX = 'reminder.';

const clock = ({ hour, minute }: Time) => `${hour}:${String(minute).padStart(2, '0')}`;

/** Everything that should be waiting in iOS right now. */
export function planReminders(
  { morning, evening }: ReminderSettings, now: Date, wornAndUnrated: boolean,
): PlannedReminder[] {
  const planned: PlannedReminder[] = [];
  if (morning.on) {
    const { hour, minute } = morning;
    planned.push({
      id: `${ID_PREFIX}morning`,
      title: 'Your outfits for today are ready',
      target: { to: 'today' },
      at: clock(morning),
      trigger: { type: SchedulableTriggerInputTypes.DAILY, hour, minute },
    });
  }
  const { hour, minute } = evening;
  const still = now.getHours() * 60 + now.getMinutes() < hour * 60 + minute;
  if (evening.on && wornAndUnrated && still) {
    const date = calendarDate(now);
    planned.push({
      id: `${ID_PREFIX}evening.${date}`,
      title: 'How was today\u2019s outfit?',
      target: { to: 'rate', date },
      at: clock(evening),
      // By the calendar and not after so many seconds, so it stays at this time in another time zone.
      trigger: {
        type: SchedulableTriggerInputTypes.CALENDAR,
        year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate(), hour, minute, second: 0,
        repeats: false,
      },
    });
  }
  return planned;
}

/** Null for anything that is not one of our reminders. */
export function readTarget(data: unknown): Target | null {
  const { to, date } = (data ?? {}) as { to?: unknown; date?: unknown };
  if (to === 'today') return { to };
  if (to === 'rate' && typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) return { to, date };
  return null;
}
