import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { createChanges } from './changes';

/**
 * Small settings kept on this phone, in the key-value store. Every failure here is logged and
 * survived: a setting that cannot be read falls back to its default, one that cannot be saved is
 * only lost at the next start.
 *
 * `what` names the value in the log, as in "Could not read <what>". It defaults to the key.
 */

/** Name, username and picture of the account (src/social/account/profile.ts). Here, so that sync can take it off the phone. */
export const PROFILE_KEY = 'social.profile';

/** The saved text, or null when there is none or it could not be read. */
export function readKv(key: string, what: string = key): string | null {
  try {
    return Storage.getItemSync(key);
  } catch (error) {
    console.warn(`Could not read ${what}`, error);
    return null;
  }
}

/** Whether it was saved. */
export function writeKv(key: string, value: string, what: string = key): boolean {
  try {
    Storage.setItemSync(key, value);
    return true;
  } catch (error) {
    console.warn(`Could not save ${what}`, error);
    return false;
  }
}

/** Whether it was removed. */
export function removeKv(key: string, what: string = key): boolean {
  try {
    return Storage.removeItemSync(key);
  } catch (error) {
    console.warn(`Could not remove ${what}`, error);
    return false;
  }
}

export type KvCodec<T> = {
  /** From the saved text, null when nothing is saved. May throw, as `JSON.parse` does: then `fallback`. */
  parse: (saved: string | null) => T;
  /** The text to save. Null removes the key. */
  serialize: (value: T) => string | null;
  /** When the saved text cannot be read or parsed. */
  fallback: T;
  what?: string;
};

/** Reads and parses, or else `fallback`. */
export function loadKv<T>(key: string, { parse, fallback, what = key }: Omit<KvCodec<T>, 'serialize'>): T {
  try {
    return parse(Storage.getItemSync(key));
  } catch (error) {
    console.warn(`Could not read ${what}`, error);
    return fallback;
  }
}

/** Serializes and saves, or removes the key when the value serializes to null. Whether it worked. */
export function saveKv<T>(key: string, value: T, { serialize, what = key }: Pick<KvCodec<T>, 'serialize' | 'what'>): boolean {
  const text = serialize(value);
  return text === null ? removeKv(key, what) : writeKv(key, text, what);
}

export type KvStore<T> = {
  /** Read once, then kept in memory. */
  get: () => T;
  /** Keeps, saves and tells the listeners, also when the save failed. */
  set: (value: T) => void;
  /** Calls `listener` after every `set`. Returns the unsubscribe function. */
  subscribe: (listener: () => void) => () => void;
  /** The value, re-rendering on every `set`. A hook. */
  useValue: () => T;
  /** Forgets the kept value, so the next `get` reads it again. For tests and a change of account. */
  reset: () => void;
};

/** One setting, kept in memory after the first read, that screens can follow. */
export function createKvStore<T>(key: string, codec: KvCodec<T>): KvStore<T> {
  const { subscribe, notify } = createChanges();
  let current: { value: T } | null = null;

  const get = (): T => (current ??= { value: loadKv(key, codec) }).value;
  const set = (value: T): void => {
    current = { value };
    saveKv(key, value, codec);
    notify();
  };

  return {
    get,
    set,
    subscribe,
    useValue: () => useSyncExternalStore(subscribe, get),
    reset: () => {
      current = null;
    },
  };
}
