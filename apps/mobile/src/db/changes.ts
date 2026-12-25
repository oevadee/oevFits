/** A list of listeners for "something was saved". */
export function createChanges() {
  const listeners = new Set<() => void>();
  return {
    /** Calls `listener` after every change. Returns the unsubscribe function. */
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    notify(): void {
      for (const listener of [...listeners]) {
        try {
          listener();
        } catch (error) {
          // The change is already saved, so a broken listener must not make it look failed.
          console.error(error);
        }
      }
    },
  };
}

type Subscribe = (listener: () => void) => unknown;

/**
 * Works `compute(await read())` out once and keeps it until one of `changes` tells about a change.
 * Callers at the same time share one result. A result that a change made old is never kept, nor
 * worked out: its callers get the new one. On an error, callers get `fallback` and the next one tries
 * again.
 */
export function cachedUntilChange<R, T>(
  changes: readonly Subscribe[], read: () => Promise<R>, compute: (data: R) => T, fallback: (error: unknown) => T,
): () => Promise<T> {
  let cached: Promise<T> | null = null;
  let watching = false;
  const get = (): Promise<T> => {
    if (!watching) {
      watching = true;
      for (const subscribe of changes) {
        subscribe(() => {
          cached = null;
        });
      }
    }
    if (cached) return cached;
    const result: Promise<T> = read()
      .then((data) => (cached === result ? compute(data) : get()))
      .catch((error: unknown) => {
        if (cached === result) cached = null;
        return fallback(error);
      });
    return (cached = result);
  };
  return get;
}
