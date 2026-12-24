import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Button, Screen, Text } from '@/components';
import { minTouch, radius, spacing, type, useTheme } from '@/theme';

import { Attribution } from './Attribution';
import { locate } from './locate';
import { MANUAL_WEATHER } from './manual';
import { ManualPicker } from './ManualPicker';
import { searchPlaces, type FoundPlace } from './openMeteo';
import { clearManualWeather, setManualWeather, setPlace } from './store';
import type { Place } from './types';
import { useDayWeather } from './useDayWeather';

const SEARCH_DELAY_MS = 350;

/** Chooses the place for the forecast, or sets the weather by hand. */
export function WeatherScreen() {
  const router = useRouter();
  const { weather, place } = useDayWeather();
  const manual = weather?.source === 'manual' ? weather : null;

  const use = (next: Place) => {
    setPlace(next);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <Screen scroll style={styles.content}>
      <Section title="Place">
        <Text color="textMuted">
          {place ? `The forecast is for ${place.name}.` : 'Choose where you are, and outfits follow the forecast.'}
        </Text>
        <LocationButton onFound={use} />
        <CitySearch onPick={use} />
      </Section>

      <Section title="Set it by hand">
        <Text color="textMuted">For today only. How does it feel outside?</Text>
        <ManualPicker weather={weather} />
        {manual ? (
          <>
            <WetSwitch
              wet={manual.wet}
              onChange={(wet) => {
                const kind = MANUAL_WEATHER.find(({ feels }) => feels === manual.feelsDay);
                if (kind) setManualWeather(kind.value, wet);
              }}
            />
            {place ? <Button label="Use the forecast again" variant="secondary" onPress={clearManualWeather} /> : null}
          </>
        ) : null}
      </Section>
      <Attribution />
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

function LocationButton({ onFound }: { onFound: (place: Place) => void }) {
  const [state, setState] = useState<'idle' | 'busy' | 'denied' | 'failed'>('idle');
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = async () => {
    setState('busy');
    let next: 'idle' | 'denied' | 'failed' = 'failed';
    try {
      const result = await locate();
      // The screen was closed, or a city was picked while waiting.
      if (!mounted.current) return;
      if (result.status === 'found') {
        onFound(result.place);
        next = 'idle';
      } else {
        next = result.status;
      }
    } catch (error) {
      console.warn('Could not use the location', error);
    } finally {
      // Never left spinning, also when saving the place fails.
      if (mounted.current) setState(next);
    }
  };

  return (
    <>
      <Button label="Use my location" variant="secondary" loading={state === 'busy'} onPress={() => void run()} />
      <Text variant="caption" color="textMuted">
        Only a rough position, to about 10 km, is sent to the weather service.
      </Text>
      {state === 'denied' ? (
        <>
          <Text color="danger" accessibilityRole="alert">
            oevFits may not use your location. Allow it in Settings, or search for your city.
          </Text>
          <Button label="Open iPhone Settings" variant="quiet" onPress={() => void Linking.openSettings()} />
        </>
      ) : null}
      {state === 'failed' ? (
        <Text color="danger" accessibilityRole="alert">
          Your location was not found. Try again, or search for your city.
        </Text>
      ) : null}
    </>
  );
}

type Search = { name: string; places: FoundPlace[] | 'failed' };

function CitySearch({ onPick }: { onPick: (place: Place) => void }) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [search, setSearch] = useState<Search | null>(null);
  const name = text.trim();
  const ready = name.length >= 2;

  useEffect(() => {
    if (!ready) return;
    const request = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(name, request.signal).then(
        (places) => {
          if (!request.signal.aborted) setSearch({ name, places });
        },
        (error: unknown) => {
          if (request.signal.aborted) return;
          console.warn('Could not search for a city', error);
          setSearch({ name, places: 'failed' });
        },
      );
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [name, ready]);

  const result = ready && search?.name === name ? search.places : null;
  return (
    <View style={styles.search}>
      <TextInput
        accessibilityLabel="Search for a city"
        placeholder="Search for a city"
        placeholderTextColor={colors.textMuted}
        value={text}
        onChangeText={setText}
        autoCorrect={false}
        autoCapitalize="words"
        clearButtonMode="while-editing"
        returnKeyType="search"
        style={[styles.input, { color: colors.text, backgroundColor: colors.surface }]}
      />
      {ready && result === null ? (
        <ActivityIndicator color={colors.textMuted} accessibilityLabel="Searching" />
      ) : null}
      {result === 'failed' ? (
        <Text color="danger" accessibilityRole="alert">
          The search needs the internet. Check your connection and try again.
        </Text>
      ) : null}
      {Array.isArray(result) && result.length === 0 ? <Text color="textMuted">No city found.</Text> : null}
      {Array.isArray(result)
        ? result.map(({ detail, ...place }, index) => (
            <Pressable
              key={`${index} ${place.latitude} ${place.longitude}`}
              accessibilityRole="button"
              accessibilityLabel={detail ? `${place.name}, ${detail}` : place.name}
              onPress={() => onPick(place)}
              style={({ pressed }) => [styles.result, { borderColor: colors.line }, pressed && styles.pressed]}
            >
              <Text>{place.name}</Text>
              {detail ? (
                <Text variant="caption" color="textMuted">
                  {detail}
                </Text>
              ) : null}
            </Pressable>
          ))
        : null}
    </View>
  );
}

function WetSwitch({ wet, onChange }: { wet: boolean; onChange: (wet: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Text style={styles.fill} accessible={false}>
        Rain or snow
      </Text>
      <Switch
        accessibilityLabel="Rain or snow"
        value={wet}
        onValueChange={onChange}
        trackColor={{ true: colors.accent, false: colors.line }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.xl },
  section: { gap: spacing.md },
  search: { gap: spacing.sm },
  input: { fontSize: type.body.fontSize, minHeight: minTouch, borderRadius: radius.md, borderCurve: 'continuous', paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  result: { minHeight: minTouch, justifyContent: 'center', paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouch },
  fill: { flex: 1 },
  pressed: { opacity: 0.6 },
});
