import { categoriesFrom, enabledCategories } from '@oevfits/core/profile/categoryRules';
import { CATEGORIES, type Category } from '@oevfits/core/wardrobe/types';
import type { SaveProfileResult } from 'oev-design-system/tokens';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { useCloset } from './closet';
import { fetchMe, hasJoined, type Me, saveMe } from './cloud/account';
import { changeProfile, fetchProfile, type ProfileChange, type ProfileRow } from './cloud/profile';

type State = {
  /** Name, username and picture. Undefined while loading. */
  me: Me | undefined;
  /** True until this person has saved a name and username in oevFits. */
  isNew: boolean;
  /** The settings of oevFits. Undefined while loading. */
  profile: ProfileRow | undefined;
  /** True once the first answer came, also when that was no answer. */
  isReady: boolean;
  failed: boolean;
  reload: () => Promise<void>;
  /** Saves the name and username, for every oev app. */
  save: (next: { name: string; username: string }) => Promise<SaveProfileResult>;
  /** Shows the change at once and saves it. Rejects, with the old value back, when it was not saved. */
  change: (change: ProfileChange) => Promise<void>;
};
const Context = createContext<State | null>(null);

/** Who is signed in and their settings, loaded once for every page. */
export function ProfileProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | undefined>(undefined);
  const [profile, setProfile] = useState<ProfileRow | undefined>(undefined);
  const [isNew, setNew] = useState(false);
  const [isReady, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const saving = useRef(0);
  /** Counts what was asked and saved, so that a late answer never undoes something newer. */
  const turn = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++turn.current;
    setFailed(false);
    try {
      const [nextMe, nextProfile, nextJoined] = await Promise.all([fetchMe(), fetchProfile(), hasJoined()]);
      if (mine !== turn.current) return;
      setMe(nextMe);
      setNew(!nextMe.username || !nextJoined);
      if (saving.current === 0) setProfile(nextProfile);
    } catch {
      if (mine === turn.current) setFailed(true);
    }
    setReady(true);
  }, []);
  useEffect(() => {
    void reload();
    // The name, the picture or a setting may have changed in another app meanwhile.
    const onShow = () => document.visibilityState === 'visible' && void reload();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [reload]);

  const save = useCallback(async (next: { name: string; username: string }) => {
    const result = await saveMe(next);
    if (result === 'ok') {
      setNew(false);
      setMe((now) => ({ avatarPath: null, ...now, ...next }));
      void reload();
    }
    return result;
  }, [reload]);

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

  const state = useMemo(
    () => ({ me, isNew, profile, isReady, failed, reload, save, change }),
    [me, isNew, profile, isReady, failed, reload, save, change],
  );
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
