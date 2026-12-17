import { useRouter } from 'expo-router';

import { Button, Segmented, Text } from '@/components';
import { useDayWeather } from '@/weather';
import { BackdropPicker } from '@/outfits/backdrop/BackdropPicker';
import { Attribution } from '@/weather/Attribution';

import { OUTFIT_COUNTS, setOutfitCount, useOutfitCount } from './count';
import { RejectedOutfits } from './RejectedOutfits';

const options = OUTFIT_COUNTS.map((count) => ({ value: String(count), label: String(count) }));

/** Goes into the settings screen. */
export function TodaySettings() {
  const router = useRouter();
  const count = useOutfitCount();
  const { place } = useDayWeather();
  return (
    <>
      <Text color="textMuted">Outfits to choose from each day</Text>
      <Segmented
        label="Outfits to choose from each day"
        options={options}
        value={String(count)}
        onChange={(value) => {
          const next = OUTFIT_COUNTS.find((option) => String(option) === value);
          if (next) setOutfitCount(next);
        }}
      />
      <Text color="textMuted">Background behind outfits</Text>
      <BackdropPicker />
      <RejectedOutfits />
      <Text color="textMuted">{place ? `Weather for ${place.name}` : 'No place for the weather yet'}</Text>
      <Button
        label={place ? 'Change the place' : 'Choose a place'}
        variant="secondary"
        onPress={() => router.navigate('/weather')}
      />
      <Attribution />
    </>
  );
}
