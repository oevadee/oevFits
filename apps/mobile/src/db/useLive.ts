import { useCallback, useEffect, useState } from 'react';

type Live<T> = { key: string; data: T; loading: boolean; error: string | null };

/**
 * Loads now, after every change, and when `key` changes. `subscribe`, `load`
 * and `initial` must stay the same between renders.
 * Until a new key has loaded, `data` still belongs to the previous one and `loading` is true.
 */
export function useLive<T>(
  subscribe: (listener: () => void) => () => void,
  load: (key: string) => Promise<T>,
  key: string,
  initial: T,
) {
  const [state, setState] = useState<Live<T>>({ key, data: initial, loading: true, error: null });
  const [attempt, setAttempt] = useState(0);
  /** Reads again, for "Try again" after an error. */
  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    let latest = 0;
    const reload = async () => {
      const request = ++latest;
      try {
        const data = await load(key);
        // A newer load, or unmounting, makes this answer stale.
        if (request === latest) setState({ key, data, loading: false, error: null });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (request === latest) {
          setState((prev) => ({
            key,
            data: prev.key === key ? prev.data : initial,
            loading: false,
            error: message,
          }));
        }
      }
    };
    const unsubscribe = subscribe(reload);
    void reload();
    return () => {
      latest = -1;
      unsubscribe();
    };
  }, [subscribe, load, key, initial, attempt]);

  const current = state.key === key;
  return {
    data: state.data,
    current,
    loading: state.loading || !current,
    error: current ? state.error : null,
    retry,
  };
}
