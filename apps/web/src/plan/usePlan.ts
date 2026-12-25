import { planWith, weatherChanged, type DayPlan } from '@oevfits/core/outfits/today/plan';
import type { Category, Occasion } from '@oevfits/core/wardrobe/types';
import type { DayWeather } from '@oevfits/core/weather/types';
import { useCallback, useEffect, useRef, useState } from 'react';

import { dayOf } from '../cloud/closet';
import { cloudStore, loadSnapshot } from './cloudStore';
import { loadProfile, lockIn, readOccasion, saveLocks, writeOccasion, type Lock } from './profile';

export type PlanState = {
  plan: DayPlan | null;
  busy: boolean;
  failed: boolean;
  /** The outfits were made for other weather. */
  outdated: boolean;
  showOthers: () => void;
  startAgain: () => void;
  /** Locked in: every outfit wears these. Shared with the phone. */
  locks: Lock[];
  lock: (garment: { id: string; category: Category }) => void;
  unlock: (id: string) => void;
  /** Only when the account uses occasions. */
  occasionsOn: boolean;
  occasion: Occasion | null;
  setOccasion: (occasion: Occasion | null) => void;
};

/**
 * Today's outfits, made on the web with the phone's engine, history, ratings and taste, as soon as
 * the weather is known. New ones are saved to the cloud, where the phone finds them too; `onSaved`
 * reloads what the page shows.
 */
export function usePlan(weather: DayWeather | null, onSaved: () => void): PlanState {
  const date = dayOf(new Date());
  const [plan, setPlan] = useState<DayPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [locks, setLocks] = useState<Lock[]>([]);
  const [occasionsOn, setOccasionsOn] = useState(false);
  const [occasion, setOccasionState] = useState(() => readOccasion(date));
  const running = useRef(false);
  /** Set by a lock change, so that the plan uses it and not what the cloud had a moment ago. */
  const pendingLocks = useRef<Lock[] | null>(null);

  const run = useCallback(async (mode: 'fill' | 'others' | 'restart') => {
    if (!weather || running.current) return;
    running.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const [snapshot, profile] = await Promise.all([loadSnapshot(), loadProfile()]);
      const locked = pendingLocks.current ?? profile.locks;
      pendingLocks.current = null;
      setLocks(locked);
      setOccasionsOn(profile.occasionsOn);
      const next = await planWith(cloudStore(snapshot), {
        date, garments: snapshot.garments, weather, count: profile.count, mode,
        locked: locked.map(({ id }) => id),
        // With occasions off, tags change nothing.
        occasion: profile.occasionsOn ? occasion : null,
      });
      setPlan(next);
      if (next.addedIds.length > 0 || mode !== 'fill') onSaved();
    } catch (error) {
      console.warn('Could not plan today', error);
      setFailed(true);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [weather, date, occasion, onSaved]);

  // Fills up today once the weather is known, and again when what it depends on changes, like the phone.
  const key = weather ? `${weather.date}:${weather.feelsDay}:${weather.wet}:${occasion}` : '';
  useEffect(() => {
    if (key) void run('fill');
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeLocks = (next: Lock[]) => {
    setLocks(next);
    pendingLocks.current = next;
    saveLocks(next).then(() => run('fill'), () => {
      pendingLocks.current = null;
      setFailed(true);
    });
  };

  const today = plan?.date === date ? plan : null;
  return {
    plan: today,
    busy,
    failed,
    outdated: today?.basis != null && weather !== null && weatherChanged(today.basis, weather),
    showOthers: () => void run('others'),
    startAgain: () => void run('restart'),
    locks,
    lock: (garment) => changeLocks(lockIn(locks, garment)),
    unlock: (id) => changeLocks(locks.filter((lock) => lock.id !== id)),
    occasionsOn,
    occasion,
    setOccasion: (next) => {
      writeOccasion(date, next);
      setOccasionState(next);
    },
  };
}
