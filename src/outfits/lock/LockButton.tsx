import { useMemo, useState } from 'react';

import { Button, Text } from '@/components';
import { useGarments } from '@/wardrobe/storage';
import { STATUSES, type Garment } from '@/wardrobe/types';

import { isLockedIn, useLocks } from './store';
import { toggleLock } from './words';

const EVERY_STATUS = { statuses: [...STATUSES] };

/** On a garment's page: lock it in for Today's outfits, or unlock it. */
export function LockButton({ garment }: { garment: Garment }) {
  const locks = useLocks();
  const { garments } = useGarments(EVERY_STATUS);
  const byId = useMemo(() => new Map(garments.map((item) => [item.id, item])), [garments]);
  const [note, setNote] = useState<string | null>(null);
  const locked = isLockedIn(locks, garment.id);
  return (
    <>
      <Button
        label={locked ? 'Unlock' : 'Lock in'}
        variant="secondary"
        accessibilityHint={locked ? 'Outfits may leave it out again' : 'Every outfit on Today wears it'}
        onPress={() => setNote(toggleLock(garment, locks, byId))}
      />
      {locked ? (
        <Text variant="caption" color="textMuted">
          {note ?? 'Locked in: every outfit on Today wears it.'}
        </Text>
      ) : null}
    </>
  );
}
