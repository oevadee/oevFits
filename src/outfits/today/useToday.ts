import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { chooseOutfit, rejectOutfit, restoreRejected, subscribeOutfits, undoChoice } from '@/outfits/storage';
import { useOccasionsEnabled } from '@/profile/occasions';
import { useGarments } from '@/wardrobe/storage';
import { STATUSES } from '@/wardrobe/types';
import { useDayWeather } from '@/weather';

import { useLocks } from '../lock/store';
import type { DayOutfit } from '../types';
import { weatherChanged } from './basis';
import { useOutfitCount } from './count';
import { useOccasion } from './occasion';
import { planDay, type DayPlan, type PlanRequest } from './planDay';

const EVERY_STATUS = [...STATUSES];

export function useToday() {
  const { date, weather, place, loading: weatherLoading, failed: weatherFailed } = useDayWeather();
  const { garments, loading: garmentsLoading, error: garmentsError, retry: reloadGarments } = useGarments({ statuses: EVERY_STATUS });
  const count = useOutfitCount();
  const locks = useLocks();
  const locked = useMemo(() => locks.map(({ id }) => id), [locks]);
  const occasionsOn = useOccasionsEnabled();
  const chosenOccasion = useOccasion(date);
  // With occasions off, tags change nothing.
  const occasion = occasionsOn ? chosenOccasion : null;
  const [plan, setPlan] = useState<DayPlan | null>(null);
  const [error, setError] = useState(false);
  /** For display. `acting` guards, since two taps can come before `busy` is drawn. */
  const [busy, setBusy] = useState(false);
  const acting = useRef(false);

  // One at a time, or two runs would both add the same missing outfits.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef(0);
  const current = useRef<Omit<PlanRequest, 'mode'>>({ date, garments, weather, count, locked, occasion });
  useEffect(() => {
    current.current = { date, garments, weather, count, locked, occasion };
  }, [date, garments, weather, count, locked, occasion]);

  const run = useCallback((mode: PlanRequest['mode']): Promise<DayPlan | null> => {
    const id = ++latest.current;
    const work = queue.current.then(async () => {
      // Newer work will look at everything again. Work the user asked for always runs.
      if (mode === 'fill' && id !== latest.current) return null;
      try {
        const next = await planDay({ ...current.current, mode });
        if (id === latest.current) {
          setPlan(next);
          setError(false);
        }
        return next;
      } catch (cause) {
        console.error('Could not prepare the outfits', cause);
        if (id === latest.current) setError(true);
        return null;
      }
    });
    queue.current = work;
    return work;
  }, []);

  const ready = !garmentsLoading && garmentsError === null;
  useEffect(() => {
    if (!ready) return;
    void run('fill');
    return subscribeOutfits(() => void run('fill'));
  }, [ready, date, garments, weather, count, locked, occasion, run]);

  /** For taps: one at a time. */
  const act = async <T,>(action: () => Promise<T>): Promise<T | null> => {
    if (acting.current) return null;
    acting.current = true;
    setBusy(true);
    try {
      return await action();
    } catch (cause) {
      console.error('Could not save the choice', cause);
      setError(true);
      return null;
    } finally {
      acting.current = false;
      setBusy(false);
    }
  };

  // After midnight the old plan is not today's any more.
  const today = plan?.date === date ? plan : null;
  const failed = error || garmentsError !== null;
  const changed = today?.basis != null && weather !== null && weatherChanged(today.basis, weather);
  return {
    date,
    weather,
    place,
    weatherLoading,
    weatherFailed,
    garments,
    occasion,
    plan: today,
    loading: garmentsLoading || (today === null && !failed),
    failed,
    busy,
    /** The outfits were made for other weather. */
    outdated: changed,
    tooLight: today?.basis?.tooLight === true && !changed,
    retry: () => {
      setError(false);
      // Outfits follow as soon as the garments are there.
      if (garmentsError !== null) reloadGarments();
      else void run('fill');
    },
    showOthers: () => act(() => run('others')),
    startAgain: () => act(() => run('restart')),
    wear: (outfit: DayOutfit) => act(() => chooseOutfit(outfit.id, weather)),
    change: () => act(() => undoChoice(date)),
    reject: (outfit: DayOutfit) => act(() => rejectOutfit(outfit.id)),
    /** Takes back every "Not for me". */
    bringBack: () => act(restoreRejected),
  };
}
