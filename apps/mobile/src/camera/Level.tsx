import { DeviceMotion } from 'expo-sensors';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { palettes, radius } from '@/theme';

import { levelFrom, sameLevel, type LevelState } from './level';

const UPDATE_MS = 100;
const RING = 32;
const BUBBLE = 10;
const TRAVEL = (RING - BUBBLE) / 2 - 3;

const colors = palettes.dark;

/**
 * Follows the phone's tilt while `active`. Never asks for permission: iOS only guards step counts
 * and activity, not raw motion. Without a sensor it stays null.
 */
function useLevel(active: boolean): LevelState | null {
  const [level, setLevel] = useState<LevelState | null>(null);

  useEffect(() => {
    if (!active) return;
    let subscription: { remove(): void } | undefined;
    let stopped = false;

    DeviceMotion.isAvailableAsync()
      .then((available) => {
        if (!available || stopped) return;
        DeviceMotion.setUpdateInterval(UPDATE_MS);
        subscription = DeviceMotion.addListener((motion) => {
          setLevel((previous) => {
            const next = levelFrom(motion, previous);
            return sameLevel(previous, next) ? previous : next;
          });
        });
      })
      // The level is a bonus. The camera works without it.
      .catch(() => {});

    return () => {
      stopped = true;
      subscription?.remove();
      setLevel(null);
    };
  }, [active]);

  return level;
}

/** A small bubble level for shooting straight down. Keeps its space while it has nothing to show. */
export function Level({ active }: { active: boolean }) {
  const level = useLevel(active);
  if (!level || level.status === 'away') return <View style={styles.space} />;

  const isLevel = level.status === 'level';
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={isLevel ? 'Phone is level' : 'Phone is tilted'}
      style={[styles.ring, isLevel && styles.ringLevel]}
    >
      <View
        style={[
          styles.bubble,
          isLevel
            ? styles.bubbleLevel
            : { transform: [{ translateX: level.x * TRAVEL }, { translateY: level.y * TRAVEL }] },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  space: { width: RING, height: RING },
  ring: {
    width: RING,
    height: RING,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringLevel: { borderColor: colors.accent, borderWidth: 2.5 },
  bubble: { width: BUBBLE, height: BUBBLE, borderRadius: radius.full, backgroundColor: colors.textMuted },
  bubbleLevel: { backgroundColor: colors.accent },
});
