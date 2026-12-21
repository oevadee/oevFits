import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

import { type Closet, fetchCloset } from './cloud/closet';

type State = { closet: Closet | undefined; error: string | null; reload: () => void; userId: string };
const Context = createContext<State | null>(null);

/** The owner's wardrobe and days, loaded once for every page. */
export function ClosetProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [closet, setCloset] = useState<Closet | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    setError(null);
    fetchCloset().then(setCloset, (failure: unknown) => setError(failure instanceof Error ? failure.message : String(failure)));
  }, []);
  useEffect(reload, [reload, userId]);
  return <Context.Provider value={{ closet, error, reload, userId }}>{children}</Context.Provider>;
}

export function useCloset(): State {
  const state = useContext(Context);
  if (!state) throw new Error('useCloset outside ClosetProvider');
  return state;
}
