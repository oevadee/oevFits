import { garment } from '@oevfits/core/outfits/engine/testing';

import { rated, ratingStorage, resetRatings, wornDay } from '@/ratings/ui/testing';

import { planReminders, readTarget } from '../plan';
import { syncReminders } from '../schedule';
import { setReminder } from '../settings';
import { phone } from '../testing';

jest.mock('expo-notifications', () => jest.requireActual('../testing').notifications);
jest.mock('@/ratings/storage', () => jest.requireActual('@/ratings/ui/testing').ratingStorage);
jest.mock('expo-location', () => ({}));
jest.mock('expo-sqlite/kv-store', () => {
  const values = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItemSync: (key: string) => values.get(key) ?? null,
      setItemSync: (key: string, value: string) => void values.set(key, value),
    },
  };
});

const DAY = '2026-12-17';
const EVENING = `reminder.evening.${DAY}`;
const worn = wornDay(DAY, [garment('tee', 'tshirt')]);
const ids = () => phone.waiting().map(({ identifier }) => identifier);
const clock = (time: string) => jest.setSystemTime(new Date(`${DAY}T${time}:00`));

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['setTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'] });
  clock('09:00');
  phone.reset();
  phone.allow(true);
  resetRatings();
  setReminder('morning', { on: false, hour: 7, minute: 30 });
  setReminder('evening', { on: true, hour: 20, minute: 0 });
});
afterEach(() => jest.useRealTimers());

test('plans nothing while both are off', async () => {
  setReminder('evening', { on: false });
  resetRatings([worn]);
  await syncReminders();
  expect(ids()).toEqual([]);
});

test('the morning one repeats daily at its time, and moves with it', async () => {
  setReminder('morning', { on: true });
  await syncReminders();
  expect(phone.waiting()).toMatchObject([{ trigger: { type: 'daily', hour: 7, minute: 30 } }]);
  setReminder('morning', { hour: 6, minute: 5 });
  await syncReminders();
  expect(phone.waiting()).toMatchObject([{ trigger: { type: 'daily', hour: 6, minute: 5 } }]);
  setReminder('morning', { on: false });
  await syncReminders();
  expect(ids()).toEqual([]);
});

test('the evening one waits only while something is worn and not rated', async () => {
  await syncReminders();
  expect(ids()).toEqual([]);
  resetRatings([worn]);
  await syncReminders();
  expect(phone.waiting()).toMatchObject([{
    identifier: EVENING,
    content: { data: { to: 'rate', date: DAY } },
    trigger: { type: 'calendar', year: 2026, month: 12, day: 17, hour: 20, minute: 0, repeats: false },
  }]);
  resetRatings();
  await syncReminders();
  expect(ids()).toEqual([]);
  resetRatings([worn]);
  await syncReminders();
  await ratingStorage.saveRating(worn.wearId, rated());
  await syncReminders();
  expect(ids()).toEqual([]);
  await ratingStorage.deleteRating(worn.wearId);
  await syncReminders();
  expect(ids()).toEqual([EVENING]);
});

test('a restart, double taps and a change during a run never make a second one', async () => {
  resetRatings([worn]);
  await Promise.all([syncReminders(), syncReminders(), syncReminders()]);
  await syncReminders();
  expect(ids()).toEqual([EVENING]);
  expect(phone.asked.scheduled).toBe(1);
  const run = syncReminders();
  resetRatings();
  void syncReminders();
  await run;
  expect(ids()).toEqual([]);
});

test('asks nothing after its time, and takes a later time the same evening', async () => {
  clock('20:00');
  resetRatings([worn]);
  await syncReminders();
  expect(ids()).toEqual([]);
  setReminder('evening', { hour: 21, minute: 15 });
  await syncReminders();
  expect(phone.waiting()).toMatchObject([{ trigger: { hour: 21, minute: 15 } }]);
});

test('the next day starts without one', async () => {
  resetRatings([worn]);
  await syncReminders();
  jest.setSystemTime(new Date('2026-12-18T00:00:05'));
  await syncReminders();
  expect(ids()).toEqual([]);
});

test('waits for permission, without asking for it', async () => {
  phone.allow(false);
  resetRatings([worn]);
  await syncReminders();
  expect(ids()).toEqual([]);
  expect(phone.asked.count).toBe(0);
  phone.allow(true);
  await syncReminders();
  expect(ids()).toEqual([EVENING]);
});

test('leaves the notifications of others alone, and says nothing personal', async () => {
  await jest.requireActual('../testing').notifications.scheduleNotificationAsync({ identifier: 'other' });
  await syncReminders();
  expect(ids()).toEqual(['other']);
  const on = { on: true, hour: 23, minute: 0 };
  const texts = planReminders({ morning: on, evening: on }, new Date(), true).map(({ title }) => title);
  expect(texts).toEqual(['Your outfits for today are ready', 'How was today\u2019s outfit?']);
});

test('takes a delivered question away once that day is rated, and not before', async () => {
  resetRatings([worn]);
  await syncReminders();
  phone.deliver();
  clock('20:30');
  await syncReminders();
  expect(phone.delivered()).toHaveLength(1);
  await ratingStorage.saveRating(worn.wearId, rated());
  jest.setSystemTime(new Date('2026-12-18T08:00:00'));
  await syncReminders();
  expect(phone.delivered()).toEqual([]);
});

test('reads only its own targets', () => {
  expect(readTarget({ to: 'today', at: '7:30' })).toEqual({ to: 'today' });
  expect(readTarget({ to: 'rate', date: DAY })).toEqual({ to: 'rate', date: DAY });
  for (const data of [null, undefined, {}, { to: 'rate' }, { to: 'rate', date: '../x' }, { to: 'lab' }]) {
    expect(readTarget(data)).toBeNull();
  }
});

test('one reminder that iOS refuses does not stop the others', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  setReminder('morning', { on: true });
  resetRatings([worn]);
  phone.refuse();
  await syncReminders();
  expect(ids()).toHaveLength(1);
  expect(warn).toHaveBeenCalledTimes(1);
  // The next pass adds the one that was refused.
  await syncReminders();
  expect(ids()).toHaveLength(2);
  warn.mockRestore();
});
