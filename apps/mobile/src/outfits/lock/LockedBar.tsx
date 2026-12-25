import { spokenName } from '@oevfits/core/outfits/today/names';
import type { Garment } from '@oevfits/core/wardrobe/types';
import type { DayWeather } from '@oevfits/core/weather/types';
import { StyleSheet, View } from 'react-native';

import { Button, Chip, Text } from '@/components';
import { spacing } from '@/theme';

import { unlock, unlockAll, type Lock } from './store';
import { clashLines, lockedGarments } from './words';

const AWAY: Record<Exclude<Garment['status'], 'available'>, string> = {
  laundry: 'in the laundry',
  archived: 'archived',
};

type Props = {
  locks: readonly Lock[];
  byId: ReadonlyMap<string, Garment>;
  weather: DayWeather | null;
  onPick: () => void;
};

/**
 * Above the outfits: what is locked in, a tap on a chip to unlock it, and a way to lock something.
 * A garment that is away keeps its lock, which counts again once it is back.
 */
export function LockedBar({ locks, byId, weather, onPick }: Props) {
  const garments = lockedGarments(locks, byId);
  if (garments.length === 0) {
    return (
      <View style={styles.bar}>
        <Button label="Lock in a garment" variant="quiet" onPress={onPick} />
      </View>
    );
  }
  const clashes = clashLines(garments, weather);
  return (
    <View style={styles.bar}>
      <Text variant="caption" color="textMuted">
        Locked in. Every outfit wears these. Tap one to unlock it.
      </Text>
      <View style={styles.chips}>
        {garments.map((garment) => {
          const away = garment.status === 'available' ? '' : ` (${AWAY[garment.status]})`;
          const name = `${spokenName(garment)}${away}`;
          return (
            <Chip
              key={garment.id}
              label={name}
              selected={garment.status === 'available'}
              accessibilityLabel={`Unlock ${name}`}
              onPress={() => unlock(garment.id)}
            />
          );
        })}
        <Chip label="Add" accessibilityLabel="Lock in another garment" onPress={onPick} />
        <Chip label="Unlock all" onPress={unlockAll} />
      </View>
      {clashes.map((line) => (
        <Text key={line} variant="caption" color="textMuted">
          {line}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: spacing.md, gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
