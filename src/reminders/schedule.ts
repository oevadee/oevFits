import * as Notifications from 'expo-notifications';

import { getWornDay } from '@/ratings/storage';
import { calendarDate } from '@/weather';

import { ID_PREFIX, planReminders, readTarget, type PlannedReminder } from './plan';
import { getReminderSettings } from './settings';

let running: Promise<void> | null = null;
let again = false;

/**
 * Makes what waits in iOS match the settings and the day. Safe to call at any time and as often as
 * you like: one run at a time, and a call during a run is followed by one more. Never throws.
 */
export function syncReminders(): Promise<void> {
  again = true;
  running ??= (async () => {
    while (again) {
      again = false;
      // Each part on its own: one that fails leaves the other to do its work.
      await attempt('Could not set the reminders', sync);
      await attempt('Could not dismiss answered reminders', dismissRated);
    }
    running = null;
  })();
  return running;
}

async function sync(): Promise<void> {
  const settings = getReminderSettings();
  const now = new Date();
  const worn = settings.evening.on ? await getWornDay(calendarDate(now)) : null;
  // Nothing is left to rate when its clothes were deleted.
  const unrated = worn !== null && worn.rating === null && worn.outfit.items.length > 0;
  const planned = planReminders(settings, now, unrated);

  const waiting = (await Notifications.getAllScheduledNotificationsAsync()).filter(({ identifier }) =>
    identifier.startsWith(ID_PREFIX),
  );
  const keep = new Set(planned.map(({ id }) => id));
  for (const { identifier } of waiting) {
    if (keep.has(identifier)) continue;
    await attempt(`Could not cancel reminder ${identifier}`, () =>
      Notifications.cancelScheduledNotificationAsync(identifier));
  }
  const missing = planned.filter((reminder) => !waiting.some((request) => isSame(request, reminder)));
  // iOS would drop them without permission. They follow once it is there.
  if (missing.length === 0 || !(await Notifications.getPermissionsAsync()).granted) return;
  for (const { id, title, target, at, trigger } of missing) {
    await attempt(`Could not schedule reminder ${id}`, () => Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title, sound: 'default', data: { ...target, at } },
      trigger,
    }));
  }
}

/** A question that has been answered should not stay on the lock screen. */
async function dismissRated(): Promise<void> {
  for (const { request } of await Notifications.getPresentedNotificationsAsync()) {
    const target = request.identifier.startsWith(ID_PREFIX) ? readTarget(request.content.data) : null;
    if (target?.to !== 'rate') continue;
    await attempt(`Could not dismiss reminder ${request.identifier}`, async () => {
      if ((await getWornDay(target.date))?.rating) await Notifications.dismissNotificationAsync(request.identifier);
    });
  }
}

/** Runs `task` and only logs a failure, so that one bad step does not stop the rest of a pass. */
async function attempt(what: string, task: () => Promise<unknown>): Promise<void> {
  try {
    await task();
  } catch (error) {
    console.warn(what, error);
  }
}

const isSame = ({ identifier, content }: Notifications.NotificationRequest, { id, title, at }: PlannedReminder) =>
  identifier === id && content.title === title && content.data?.at === at;
