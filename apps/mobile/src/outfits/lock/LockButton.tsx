import { ANY_STATUS, type Garment } from '@oevfits/core/wardrobe/types';
import { useMemo, useState } from 'react';

import { IconButton } from '@/components';
import { useGarments } from '@/wardrobe/storage';

import { isLockedIn, useLocks } from './store';
import { toggleLock } from './words';

/** Whether a garment is locked in for Today's outfits, a way to switch it, and what to say about it. */
export function useLockToggle(garment: Garment): { locked: boolean; toggle: () => void; note: string | null } {
  const locks = useLocks();
  const { garments } = useGarments({ statuses: ANY_STATUS });
  const byId = useMemo(() => new Map(garments.map((item) => [item.id, item])), [garments]);
  const [note, setNote] = useState<string | null>(null);
  const locked = isLockedIn(locks, garment.id);
  return {
    locked,
    toggle: () => setNote(toggleLock(garment, locks, byId)),
    note: locked ? (note ?? 'Locked in: every outfit on Today wears it.') : null,
  };
}

/** On a garment's page: a round button that locks it in for Today's outfits, or unlocks it. */
export function LockButton({ locked, onPress }: { locked: boolean; onPress: () => void }) {
  return (
    <IconButton
      icon={locked ? 'lock.open' : 'lock'}
      label={locked ? 'Unlock' : 'Lock in'}
      showLabel
      accessibilityHint={locked ? 'Outfits may leave it out again' : 'Every outfit on Today wears it'}
      onPress={onPress}
    />
  );
}
