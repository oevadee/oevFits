import { Button, Card, Chip, Loading, TextField } from 'oev-design-system/web';
import { useEffect, useState } from 'react';

import { describeFeels, describeRain } from '@/weather/describe';
import { MANUAL_WEATHER } from '@/weather/manual';
import { searchPlaces, type FoundPlace } from '@/weather/openMeteo';

import { Icon } from '../ui/icons';
import { Problem } from '../ui/Problem';
import type { WeatherState } from './useWeather';
import { locate } from './weather';

/** Today's weather, and where it is for. Outfits are made for it. */
export function WeatherCard({ state }: { state: WeatherState }) {
  const { place, weather, loading, failed, retry, setManual } = state;
  const [editing, setEditing] = useState(false);
  const manual = weather?.source === 'manual';

  return (
    <Card title="Weather" action={place && !editing && <Button variant="quiet" small label="Change place" onPress={() => setEditing(true)} />}>
      {(!place || editing) ? (
        <PlacePicker state={state} onDone={() => setEditing(false)} canCancel={!!place} />
      ) : (
        <>
          {weather ? (
            <p className="weather-line">
              <Icon name={weather.wet ? 'rain' : 'today'} size={18} />
              <span>{describeFeels(weather)} · {describeRain(weather)}</span>
            </p>
          ) : loading ? <Loading label="Getting the forecast…" /> : null}
          <p className="small muted">{manual ? 'Set by hand for today' : place.name}</p>
          {failed && !manual && <Problem text="The forecast could not be loaded." onRetry={retry} />}
        </>
      )}
      {(failed || manual || !place) && !editing && (
        <div className="stack-s">
          <span className="small muted">How does it feel outside?</span>
          <div className="chips">
            {MANUAL_WEATHER.map((item) => (
              <Chip key={item.value} label={item.label} selected={weather?.source === 'manual' && weather.feelsDay === item.feels}
                onPress={() => setManual(item.value, weather?.source === 'manual' && weather.wet)} />
            ))}
            {manual && <Chip label="Use the forecast" onPress={() => setManual(null)} />}
          </div>
        </div>
      )}
      <a className="link small" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo.com</a>
    </Card>
  );
}

function PlacePicker({ state, onDone, canCancel }: { state: WeatherState; onDone: () => void; canCancel: boolean }) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<FoundPlace[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    const name = query.trim();
    setFailed(false);
    if (name.length < 2) return setFound(null);
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(name, controller.signal).then(setFound, () => {
        if (controller.signal.aborted) return;
        setFound(null);
        setFailed(true);
      });
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, attempt]);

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
      <TextField type="search" value={query} onChangeText={setQuery} placeholder="Search for your city" aria-label="City" />
      {failed && <Problem text="Cities could not be searched. Check your connection." onRetry={() => setAttempt((value) => value + 1)} />}
      {found?.length === 0 && <p className="small muted">No city by that name.</p>}
      {found && found.length > 0 && (
        <div className="places">
          {found.map((place) => (
            <button type="button" key={`${place.latitude},${place.longitude},${place.name}`} className="place"
              onClick={() => { state.setPlace({ name: place.name, latitude: place.latitude, longitude: place.longitude }); onDone(); }}>
              <span>{place.name}</span>{place.detail && <span className="small muted"> {place.detail}</span>}
            </button>
          ))}
        </div>
      )}
      <div className="actions-row">
        <Button variant="secondary" small label="Use my location" onPress={useLocation} />
        {canCancel && <Button variant="quiet" small label="Cancel" onPress={onDone} />}
      </div>
      {problem && <Problem text={problem} />}
    </div>
  );
}
