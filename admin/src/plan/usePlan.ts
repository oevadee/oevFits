import { useCallback, useEffect, useRef, useState } from 'react';

import { DEFAULT_OUTFIT_COUNT, isOutfitCount } from '@/outfits/today/counts';
import { planWith, weatherChanged, type DayPlan } from '@/outfits/today/plan';
import type { DayWeather } from '@/weather/types';

import { dayOf } from '../cloud/closet';
import { supabase } from '../supabase';
import { cloudStore, loadSnapshot } from './cloudStore';

/** How many outfits a day, as set on the phone or on the profile page. */
async function outfitCount(): Promise<number> {
  const { data } = await supabase.from('profiles').select('outfit_count').is('deleted_at', null).maybeSingle();
  const count = (data as { outfit_count?: unknown } | null)?.outfit_count;
  return isOutfitCount(count) ? count : DEFAULT_OUTFIT_COUNT;
}

export type PlanState = {
  plan: DayPlan | null;
  busy: boolean;
  failed: boolean;
  /** The outfits were made for other weather. */
  outdated: boolean;
  showOthers: () => void;
  startAgain: () => void;
};

/**
 * Today's outfits, made on the web with the phone's engine, history, ratings and taste, as soon as
 * the weather is known. New ones are saved to the cloud, where the phone finds them too; `onSaved`
 * reloads what the page shows.
 */
export function usePlan(weather: DayWeather | null, onSaved: () => void): PlanState {
  const [plan, setPlan] = useState<DayPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const running = useRef(false);
  const date = dayOf(new Date());

  const run = useCallback(async (mode: 'fill' | 'others' | 'restart') => {
    if (!weather || running.current) return;
    running.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const [snapshot, count] = await Promise.all([loadSnapshot(), outfitCount()]);
      const next = await planWith(cloudStore(snapshot), { date, garments: snapshot.garments, weather, count, mode });
      setPlan(next);
      if (next.addedIds.length > 0 || mode !== 'fill') onSaved();
    } catch (error) {
      console.warn('Could not plan today', error);
      setFailed(true);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [weather, date, onSaved]);

  // Fills up today once the weather is known, like the phone does when it opens.
  const weatherKey = weather ? `${weather.date}:${weather.feelsDay}:${weather.wet}` : '';
  useEffect(() => {
    if (weatherKey) void run('fill');
  }, [weatherKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = plan?.date === date ? plan : null;
  return {
    plan: today,
    busy,
    failed,
    outdated: today?.basis != null && weather !== null && weatherChanged(today.basis, weather),
    showOthers: () => void run('others'),
    startAgain: () => void run('restart'),
  };
}
