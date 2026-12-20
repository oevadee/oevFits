import { useCallback, useEffect, useState } from 'react';

/** Loads once, and again on reload(). */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    setError(null);
    load().then(setData, (failure: unknown) => setError(failure instanceof Error ? failure.message : String(failure)));
  }, [load]);
  useEffect(reload, [reload]);
  return { data, error, reload, setData };
}
