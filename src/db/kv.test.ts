import { act, renderHook } from '@testing-library/react-native';

import { createKvStore, loadKv, readKv, removeKv, saveKv, writeKv } from './kv';

const mockValues = new Map<string, string>();
const mockBroken = { value: false };
jest.mock('expo-sqlite/kv-store', () => {
  const guard = <T,>(run: () => T): T => {
    if (mockBroken.value) throw new Error('disk on fire');
    return run();
  };
  return {
    __esModule: true,
    default: {
      getItemSync: (key: string) => guard(() => mockValues.get(key) ?? null),
      setItemSync: (key: string, value: string) => guard(() => void mockValues.set(key, value)),
      removeItemSync: (key: string) => guard(() => mockValues.delete(key)),
    },
  };
});

let warn: jest.SpyInstance;
beforeEach(() => {
  mockValues.clear();
  mockBroken.value = false;
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

const json = { parse: (saved: string | null) => JSON.parse(saved ?? '[]') as number[], serialize: JSON.stringify, fallback: [] as number[] };

describe('raw values', () => {
  test('read, write and remove', () => {
    expect(readKv('a')).toBeNull();
    expect(writeKv('a', '1')).toBe(true);
    expect(readKv('a')).toBe('1');
    expect(removeKv('a')).toBe(true);
    expect(readKv('a')).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  test('survive a storage that throws, and say what failed', () => {
    mockBroken.value = true;
    expect(readKv('a', 'the thing')).toBeNull();
    expect(writeKv('a', '1')).toBe(false);
    expect(removeKv('a')).toBe(false);
    expect(warn.mock.calls.map(([message]) => message)).toEqual(['Could not read the thing', 'Could not save a', 'Could not remove a']);
  });
});

describe('parsed values', () => {
  test('bad JSON gives the fallback', () => {
    mockValues.set('list', '{nope');
    expect(loadKv('list', json)).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  test('a storage that throws gives the fallback, without parsing', () => {
    const parse = jest.fn(json.parse);
    mockBroken.value = true;
    expect(loadKv('list', { ...json, parse, fallback: [9] })).toEqual([9]);
    expect(parse).not.toHaveBeenCalled();
  });

  test('nothing saved is parsed as null', () => {
    expect(loadKv('list', { ...json, fallback: [9] })).toEqual([]);
  });

  test('serializing to null removes the key', () => {
    mockValues.set('day', 'monday');
    expect(saveKv<string | null>('day', null, { serialize: (day) => day })).toBe(true);
    expect(mockValues.has('day')).toBe(false);
  });
});

describe('createKvStore', () => {
  test('reads once, then keeps the value in memory', () => {
    mockValues.set('list', '[1]');
    const store = createKvStore('list', json);
    expect(store.get()).toEqual([1]);
    mockValues.set('list', '[2]');
    expect(store.get()).toBe(store.get());
    expect(store.get()).toEqual([1]);
    store.reset();
    expect(store.get()).toEqual([2]);
  });

  test('bad JSON gives the fallback once', () => {
    mockValues.set('list', 'oops');
    const store = createKvStore('list', { ...json, fallback: [7] });
    expect(store.get()).toEqual([7]);
    expect(store.get()).toEqual([7]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  test('set saves, notifies, and unsubscribing stops it', () => {
    const store = createKvStore('list', json);
    const listener = jest.fn(() => expect(store.get()).toEqual([3]));
    const unsubscribe = store.subscribe(listener);
    store.set([3]);
    expect(mockValues.get('list')).toBe('[3]');
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    store.set([4]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  test('a failed save still keeps the value for this run and notifies', () => {
    const store = createKvStore('list', json);
    const listener = jest.fn();
    store.subscribe(listener);
    mockBroken.value = true;
    store.set([5]);
    expect(store.get()).toEqual([5]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('Could not save list', expect.any(Error));
  });

  test('a falsy value is kept too', () => {
    mockValues.set('flag', '0');
    const parse = jest.fn((saved: string | null) => saved === '1');
    const store = createKvStore('flag', { parse, serialize: (on: boolean) => (on ? '1' : '0'), fallback: false });
    expect(store.get()).toBe(false);
    expect(store.get()).toBe(false);
    expect(parse).toHaveBeenCalledTimes(1);
  });

  test('useValue follows set', async () => {
    const store = createKvStore('list', json);
    const { result } = await renderHook(() => store.useValue());
    expect(result.current).toEqual([]);
    await act(() => store.set([6]));
    expect(result.current).toEqual([6]);
  });
});
