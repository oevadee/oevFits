import { lockClash, type LockClash } from '@oevfits/core/outfits/engine';
import { phrase, spokenName } from '@oevfits/core/outfits/today/names';
import type { Garment } from '@oevfits/core/wardrobe/types';
import type { DayWeather } from '@oevfits/core/weather/types';

import { lockIn, unlock, type Lock } from './store';

const CLASH: Record<LockClash, string> = {
  light: 'is light for today, so the rest is as warm as it can be',
  warm: 'is warm for today, so the rest is as light as it can be',
  rain: 'is not made for rain',
};

/** One line per locked garment that does not suit the day, such as 'The shorts are locked in, but…'. */
export function clashLines(garments: readonly Garment[], weather: DayWeather | null): string[] {
  if (!weather) return [];
  return garments.flatMap((garment) => {
    if (garment.status !== 'available') return [];
    const clash = lockClash(garment, weather);
    return clash ? [`${spokenName(garment)} ${CLASH[clash]}.`] : [];
  });
}

/** What a lock stands for now. Locks of deleted garments are left out. */
export function lockedGarments(locks: readonly Lock[], byId: ReadonlyMap<string, Garment>): Garment[] {
  return locks.flatMap(({ id }) => byId.get(id) ?? []);
}

/** For the note after a lock moved from one garment, or two, to another. */
export const switchedLine = (from: Garment | readonly Garment[], to: Garment): string =>
  `Locked in ${phrase(to)} instead of ${([] as Garment[]).concat(from).map(phrase).join(' and ')}.`;

/** Locks it in, or unlocks it when it already is. Returns a note when another garment lost its lock. */
export function toggleLock(garment: Garment, locks: readonly Lock[], byId: ReadonlyMap<string, Garment>): string | null {
  if (locks.some(({ id }) => id === garment.id)) {
    unlock(garment.id);
    return null;
  }
  const from = lockIn(garment).flatMap(({ id }) => byId.get(id) ?? []);
  return from.length > 0 ? switchedLine(from, garment) : null;
}
