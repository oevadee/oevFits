import type { DayWeather, Place } from '@oevfits/core/weather/types';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useCalendarDate } from './date';
import { getState, refresh, subscribe } from './store';

export type DayWeatherState = {
  /** Today on the phone's calendar. */
  date: string;
  /** What the user said, else the forecast for today, else null: then ask how it feels outside. */
  weather: DayWeather | null;
  place: Place | null;
  loading: boolean;
  /** The last attempt failed, so `weather` may be old or missing. */
  failed: boolean;
};

/** Keeps the forecast for today fresh while a screen uses it. */
export function useDayWeather(): DayWeatherState {
  const date = useCalendarDate();
  const { place, days, manual, loading, failed } = useSyncExternalStore(subscribe, getState);

  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [date]);

  const weather = manual?.date === date ? manual : (days.find((day) => day.date === date) ?? null);
  return { date, weather, place, loading, failed };
}
