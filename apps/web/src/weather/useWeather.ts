import type { DayWeather, ManualWeather, Place } from '@oevfits/core/weather/types';
import { useCallback, useEffect, useState } from 'react';

import { dayOf } from '../cloud/closet';
import { forecastToday, readManual, readPlace, writeManual, writePlace } from './weather';

export type WeatherState = {
  place: Place | null;
  /** What outfits are made for: what was set by hand, else the forecast. */
  weather: DayWeather | null;
  loading: boolean;
  failed: boolean;
  setPlace: (place: Place) => void;
  setManual: (kind: ManualWeather | null, wet?: boolean) => void;
  retry: () => void;
};

export function useWeather(): WeatherState {
  const today = dayOf(new Date());
  const [place, setPlaceState] = useState(readPlace);
  const [manual, setManualState] = useState(() => readManual(today));
  const [forecast, setForecast] = useState<DayWeather | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!place) return;
    let live = true;
    setLoading(true);
    setFailed(false);
    forecastToday(place).then(
      (day) => live && setForecast(day),
      () => live && setFailed(true),
    ).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [place, attempt]);

  const setPlace = useCallback((next: Place) => {
    writePlace(next);
    setManualState(null);
    setForecast(null);
    setPlaceState(next);
  }, []);
  const setManual = useCallback((kind: ManualWeather | null, wet = false) => setManualState(writeManual(today, kind, wet)), [today]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { place, weather: manual ?? (forecast?.date === today ? forecast : null), loading, failed, setPlace, setManual, retry };
}
