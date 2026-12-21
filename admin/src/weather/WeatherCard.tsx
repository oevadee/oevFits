import { useEffect, useState } from 'react';

import { describeFeels, describeRain } from '@/weather/describe';
import { MANUAL_WEATHER } from '@/weather/manual';
import { searchPlaces, type FoundPlace } from '@/weather/openMeteo';

import { Icon } from '../ui/icons';
import type { WeatherState } from './useWeather';
import { locate } from './weather';

/** Today's weather, and where it is for. Outfits are made for it. */
export function WeatherCard({ state }: { state: WeatherState }) {
  const { place, weather, loading, failed, retry, setManual } = state;
  const [editing, setEditing] = useState(false);
  const manual = weather?.source === 'manual';

  return (
    <section className="card stack-s" aria-label="Weather">
      <div className="card-head">
        <h2 className="title-s">Weather</h2>
        {place && !editing && <button className="link small" onClick={() => setEditing(true)}>Change place</button>}
      </div>
      {(!place || editing) ? (
        <PlacePicker state={state} onDone={() => setEditing(false)} canCancel={!!place} />
      ) : (
        <>
          {weather ? (
            <p className="weather-line">
              <Icon name={weather.wet ? 'rain' : 'today'} size={18} />
              <span>{describeFeels(weather)} · {describeRain(weather)}</span>
            </p>
          ) : loading ? <p className="small muted">Getting the forecast…</p> : null}
          <p className="small muted">{manual ? 'Set by hand for today' : place.name}</p>
          {failed && !manual && (
            <p className="small error">Couldn't get the forecast. <button className="link small" onClick={retry}>Try again</button></p>
          )}
        </>
      )}
      {(failed || manual || !place) && !editing && (
        <div className="stack-s">
          <span className="small muted">How does it feel outside?</span>
          <div className="chips">
            {MANUAL_WEATHER.map((item) => (
              <button key={item.value} className={weather?.source === 'manual' && weather.feelsDay === item.feels ? 'chip active' : 'chip'}
                onClick={() => setManual(item.value, weather?.source === 'manual' && weather.wet)}>{item.label}</button>
            ))}
            {manual && <button className="chip" onClick={() => setManual(null)}>Use the forecast</button>}
          </div>
        </div>
      )}
      <a className="link small" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo.com</a>
    </section>
  );
}

function PlacePicker({ state, onDone, canCancel }: { state: WeatherState; onDone: () => void; canCancel: boolean }) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<FoundPlace[] | null>(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    const name = query.trim();
    if (name.length < 2) return setFound(null);
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(name, controller.signal).then(setFound, () => !controller.signal.aborted && setFound([]));
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  const useLocation = () => {
    setProblem('');
    locate().then(
      (place) => { state.setPlace(place); onDone(); },
      (error: Error) => setProblem(error.message === 'denied'
        ? 'Location is blocked for this site. Search for your city instead.'
        : "Couldn't find your location. Search for your city instead."),
    );
  };

  return (
    <div className="stack-s">
      <span className="small muted">Pick where you are, so outfits suit the weather.</span>
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search for your city" aria-label="City" />
      {found?.length === 0 && <p className="small muted">No city by that name.</p>}
      {found && found.length > 0 && (
        <div className="places">
          {found.map((place) => (
            <button key={`${place.latitude},${place.longitude},${place.name}`} className="place"
              onClick={() => { state.setPlace({ name: place.name, latitude: place.latitude, longitude: place.longitude }); onDone(); }}>
              <span>{place.name}</span>{place.detail && <span className="small muted"> {place.detail}</span>}
            </button>
          ))}
        </div>
      )}
      <div className="actions-row">
        <button className="button ghost small-button" onClick={useLocation}>Use my location</button>
        {canCancel && <button className="link small" onClick={onDone}>Cancel</button>}
      </div>
      {problem && <p className="small error">{problem}</p>}
    </div>
  );
}
