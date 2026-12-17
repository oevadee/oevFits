import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';

export type ReminderKind = 'morning' | 'evening';
/** On the clock of the phone, wherever it is. */
export type Time = { hour: number; minute: number };
export type Reminder = Time & {
  /** What the owner asked for. iPhone Settings can still block it. */
  on: boolean;
};
export type ReminderSettings = Record<ReminderKind, Reminder>;

const KEY = 'reminders';
const DEFAULTS: ReminderSettings = {
  morning: { on: false, hour: 7, minute: 30 },
  evening: { on: false, hour: 20, minute: 0 },
};

const { subscribe, notify } = createChanges();
export { subscribe as subscribeReminderSettings };

let current: ReminderSettings | null = null;

const within = (value: unknown, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;

function parse(saved: Partial<Reminder> | undefined, fallback: Reminder): Reminder {
  if (!saved || !within(saved.hour, 23) || !within(saved.minute, 59)) return fallback;
  return { on: saved.on === true, hour: saved.hour, minute: saved.minute };
}

export function getReminderSettings(): ReminderSettings {
  if (current) return current;
  try {
    const saved = JSON.parse(Storage.getItemSync(KEY) ?? '{}') as Partial<ReminderSettings> | null;
    current = {
      morning: parse(saved?.morning, DEFAULTS.morning),
      evening: parse(saved?.evening, DEFAULTS.evening),
    };
  } catch (error) {
    console.warn('Could not read the reminders', error);
    current = DEFAULTS;
  }
  return current;
}

export function setReminder(kind: ReminderKind, change: Partial<Reminder>): void {
  const settings = getReminderSettings();
  current = { ...settings, [kind]: { ...settings[kind], ...change } };
  try {
    Storage.setItemSync(KEY, JSON.stringify(current));
  } catch (error) {
    console.warn('Could not save the reminders', error);
  }
  notify();
}

export const useReminderSettings = (): ReminderSettings =>
  useSyncExternalStore(subscribe, getReminderSettings);
