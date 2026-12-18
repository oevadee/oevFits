import { createKvStore } from '@/db/kv';

export type ReminderKind = 'morning' | 'evening';
/** On the clock of the phone, wherever it is. */
export type Time = { hour: number; minute: number };
export type Reminder = Time & {
  /** What the owner asked for. iPhone Settings can still block it. */
  on: boolean;
};
export type ReminderSettings = Record<ReminderKind, Reminder>;

const DEFAULTS: ReminderSettings = {
  morning: { on: false, hour: 7, minute: 30 },
  evening: { on: false, hour: 20, minute: 0 },
};

const within = (value: unknown, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;

function parse(saved: Partial<Reminder> | undefined, fallback: Reminder): Reminder {
  if (!saved || !within(saved.hour, 23) || !within(saved.minute, 59)) return fallback;
  return { on: saved.on === true, hour: saved.hour, minute: saved.minute };
}

const store = createKvStore<ReminderSettings>('reminders', {
  parse: (json) => {
    const saved = JSON.parse(json ?? '{}') as Partial<ReminderSettings> | null;
    return {
      morning: parse(saved?.morning, DEFAULTS.morning),
      evening: parse(saved?.evening, DEFAULTS.evening),
    };
  },
  serialize: (settings) => JSON.stringify(settings),
  fallback: DEFAULTS,
  what: 'the reminders',
});

export const subscribeReminderSettings = store.subscribe;
export const getReminderSettings = store.get;

export function setReminder(kind: ReminderKind, change: Partial<Reminder>): void {
  const settings = store.get();
  store.set({ ...settings, [kind]: { ...settings[kind], ...change } });
}

export const useReminderSettings = store.useValue;
