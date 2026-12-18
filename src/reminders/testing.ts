import type { NotificationRequestInput, NotificationResponse } from 'expo-notifications';

// An in-memory stand-in for 'expo-notifications'. Like iOS it keeps one request per identifier.
let waiting = new Map<string, NotificationRequestInput>();
let delivered: NotificationRequestInput[] = [];
let granted = false;
let answer = true;
let refusals = 0;
let last: NotificationResponse | null = null;
const taps = new Set<(response: NotificationResponse) => void>();
const asked = { count: 0, scheduled: 0 };

export const phone = {
  waiting: () => [...waiting.values()],
  delivered: () => delivered,
  /** Its time has come. */
  deliver: () => {
    delivered = phone.waiting();
    waiting = new Map();
  },
  asked,
  /** The next `count` requests to schedule fail. */
  refuse: (count = 1) => {
    refusals = count;
  },
  /** What the owner has allowed, and what they say when asked. */
  allow: (now: boolean, whenAsked = now) => {
    granted = now;
    answer = whenAsked;
  },
  reset: () => {
    waiting = new Map();
    delivered = [];
    last = null;
    taps.clear();
    asked.count = 0;
    asked.scheduled = 0;
    refusals = 0;
    phone.allow(false, true);
  },
  /** A tap. Without the app running, only the last response remains of it. */
  tap: (identifier: string, data: Record<string, unknown>, date = 1) => {
    last = {
      actionIdentifier: 'default',
      notification: { date, request: { identifier, content: { data }, trigger: null } },
    } as unknown as NotificationResponse;
    taps.forEach((listener) => listener(last!));
  },
};

const aMoment = () => new Promise<void>((resolve) => setTimeout(resolve, 1));
const permission = () => ({ granted });

export const notifications = {
  DEFAULT_ACTION_IDENTIFIER: 'default',
  SchedulableTriggerInputTypes: { DAILY: 'daily', CALENDAR: 'calendar' },
  setNotificationHandler: () => {},
  getPermissionsAsync: async () => permission(),
  requestPermissionsAsync: async () => {
    asked.count += 1;
    granted ||= answer;
    return permission();
  },
  getAllScheduledNotificationsAsync: async () => {
    await aMoment();
    return phone.waiting();
  },
  scheduleNotificationAsync: async (request: NotificationRequestInput) => {
    await aMoment();
    if (refusals > 0) {
      refusals -= 1;
      throw new Error('Refused');
    }
    asked.scheduled += 1;
    waiting.set(request.identifier ?? `random-${asked.scheduled}`, request);
  },
  cancelScheduledNotificationAsync: async (identifier: string) => {
    await aMoment();
    waiting.delete(identifier);
  },
  getPresentedNotificationsAsync: async () => delivered.map((request) => ({ date: 1, request })),
  dismissNotificationAsync: async (identifier: string) => {
    delivered = delivered.filter((request) => request.identifier !== identifier);
  },
  addNotificationResponseReceivedListener: (listener: (response: NotificationResponse) => void) => {
    taps.add(listener);
    return { remove: () => void taps.delete(listener) };
  },
  getLastNotificationResponse: () => last,
  clearLastNotificationResponse: () => {
    last = null;
  },
};
