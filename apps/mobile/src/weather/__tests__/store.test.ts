import type { DayWeather } from '@oevfits/core/weather/types';

const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockKv.get(key) ?? null,
    setItemSync: (key: string, value: string) => void mockKv.set(key, value),
  },
}));
const mockFetch = jest.fn();
jest.mock('@oevfits/core/weather/openMeteo', () => ({ fetchForecast: (...args: unknown[]) => mockFetch(...args) }));

const warsaw = { name: 'Warsaw', latitude: 52.2, longitude: 21 };
const oslo = { name: 'Oslo', latitude: 59.9, longitude: 10.8 };
const day = (date: string, feelsDay: number): DayWeather => ({
  date, feelsDay, feelsHigh: feelsDay, feelsLow: feelsDay, rainChance: 0, rainMm: 0, wet: false, code: 0,
  source: 'forecast', fetchedAt: Date.now(),
});
/** As after an app start: only the saved values are left. */
const start = () => {
  let store!: typeof import('../store');
  jest.isolateModules(() => {
    store = require('../store');
  });
  return store;
};

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 17, 9) });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockKv.clear();
  mockFetch.mockReset().mockImplementation(async () => [day('2026-12-17', 3), day('2026-12-18', 5)]);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('never uses the network without a place', async () => {
  const store = start();
  await store.refresh();
  expect(mockFetch).not.toHaveBeenCalled();
});

test('keeps a forecast for 3 hours, also after a restart', async () => {
  const store = start();
  store.setPlace(warsaw);
  await jest.runAllTimersAsync();
  expect(store.getState().days[0]?.feelsDay).toBe(3);
  const again = start();
  expect(again.getState()).toMatchObject({ place: warsaw, loading: false });
  await again.refresh();
  expect(mockFetch).toHaveBeenCalledTimes(1);
  jest.setSystemTime(new Date(2026, 11, 17, 12, 1));
  await again.refresh();
  expect(mockFetch).toHaveBeenCalledTimes(2);
});

test('offline, keeps the old forecast and waits before trying again', async () => {
  const store = start();
  store.setPlace(warsaw);
  await jest.runAllTimersAsync();
  mockFetch.mockRejectedValue(new Error('offline'));
  jest.setSystemTime(new Date(2026, 11, 18, 8));
  await store.refresh();
  expect(store.getState()).toMatchObject({ failed: true, loading: false });
  expect(store.getState().days[1]?.date).toBe('2026-12-18');
  await store.refresh();
  expect(mockFetch).toHaveBeenCalledTimes(2);
});

test('a late answer for the old place is ignored', async () => {
  const store = start();
  let answer!: (days: DayWeather[]) => void;
  mockFetch.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  store.setPlace(warsaw);
  const signal = mockFetch.mock.calls[0]![3] as AbortSignal;
  store.setPlace(oslo);
  expect(signal.aborted).toBe(true);
  await jest.runAllTimersAsync();
  answer([day('2026-12-17', 99)]);
  await jest.runAllTimersAsync();
  expect(store.getState()).toMatchObject({ place: oslo, loading: false });
  expect(store.getState().days[0]?.feelsDay).toBe(3);
});

test('remembers weather set by hand, until a new place is chosen', async () => {
  start().setManualWeather('freezing', true);
  const store = start();
  expect(store.getState().manual).toMatchObject({ date: '2026-12-17', feelsDay: -5, wet: true, source: 'manual' });
  store.setPlace(warsaw);
  expect(store.getState().manual).toBeNull();
});

test('ignores broken saved values', () => {
  mockKv.set('weather.place', '{"name":1}');
  mockKv.set('weather.days', '[null]');
  mockKv.set('weather.manual', 'oops');
  expect(start().getState()).toMatchObject({ place: null, days: [], manual: null });
});
