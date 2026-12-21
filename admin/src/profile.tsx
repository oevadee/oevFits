import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { categoriesFrom, enabledCategories } from '@/profile/categoryRules';
import { CATEGORIES, type Category } from '@/wardrobe/types';

import { useCloset } from './closet';
import { type Account, fetchAccount } from './cloud/account';
import { changeProfile, fetchProfile, type ProfileChange, type ProfileRow } from './cloud/profile';

type State = {
  /** Undefined while loading. */
  account: Account | null | undefined;
  profile: ProfileRow | undefined;
  failed: boolean;
  reload: () => Promise<void>;
  /** Shows the change at once and saves it. Rejects, with the old value back, when it was not saved. */
  change: (change: ProfileChange) => Promise<void>;
};
const Context = createContext<State | null>(null);

/** The account and its settings, loaded once for every page. */
export function ProfileProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [profile, setProfile] = useState<ProfileRow | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const saving = useRef(0);

  const reload = useCallback(async () => {
    setFailed(false);
    try {
      const [nextAccount, nextProfile] = await Promise.all([fetchAccount(), fetchProfile()]);
      setAccount(nextAccount);
      if (saving.current === 0) setProfile(nextProfile);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => void reload(), [reload]);

  const change = useCallback(async (patchOf: ProfileChange) => {
    saving.current += 1;
    setProfile((row) => row && { ...row, ...patchOf(row) });
    let saved: ProfileRow | null = null;
    try {
      saved = await changeProfile(patchOf);
    } finally {
      saving.current -= 1;
      // Later changes are still on screen only. The last one to finish shows what the cloud has.
      if (saving.current === 0) {
        if (saved) setProfile(saved);
        else void reload();
      }
    }
  }, [reload]);

  const state = useMemo(() => ({ account, profile, failed, reload, change }), [account, profile, failed, reload, change]);
  return <Context.Provider value={state}>{children}</Context.Provider>;
}

export function useProfile(): State {
  const state = useContext(Context);
  if (!state) throw new Error('useProfile outside ProfileProvider');
  return state;
}

/** How many pieces each category holds, archived ones too. Only categories with clothes are present. */
export function useOwnedCounts(): ReadonlyMap<Category, number> {
  const { closet } = useCloset();
  return useMemo(() => {
    const counts = new Map<Category, number>();
    for (const { category } of closet?.garments.values() ?? []) counts.set(category, (counts.get(category) ?? 0) + 1);
    return counts;
  }, [closet]);
}

/** The categories switched on for this account. All of them until that is known. */
export function useEnabledCategories(): readonly Category[] {
  const { profile } = useProfile();
  const owned = useOwnedCounts();
  return useMemo(
    () => (profile ? enabledCategories(categoriesFrom(profile.categories), owned.keys()) : CATEGORIES),
    [profile, owned],
  );
}
