import { useEffect, useState } from 'react';

import type { LabItem } from '../types';
import { listLabItems, subscribe } from './store';

type State = { items: LabItem[]; loading: boolean; error: string | null };

/** All items, newest first. Reloads after every change. */
export function useLabItems(): State {
  const [state, setState] = useState<State>({ items: [], loading: true, error: null });

  useEffect(() => {
    let latest = 0;
    const load = async () => {
      const request = ++latest;
      try {
        const items = await listLabItems();
        // A newer load, or unmounting, makes this answer stale.
        if (request === latest) setState({ items, loading: false, error: null });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (request === latest) setState((prev) => ({ ...prev, loading: false, error: message }));
      }
    };
    const unsubscribe = subscribe(load);
    void load();
    return () => {
      latest = -1;
      unsubscribe();
    };
  }, []);

  return state;
}
