import { useState } from 'react';

import { Text } from '@/components';

import { ExportBackup } from './ExportBackup';
import { RestoreBackup } from './RestoreBackup';

/** The backup part of Settings, below its heading. */
export function BackupSection() {
  // One at a time: a restore would change the clothes that an export is collecting.
  const [busy, setBusy] = useState<'export' | 'restore' | null>(null);
  return (
    <>
      <Text color="textMuted">
        One file with all your clothes, photos and outfits. Save it to Files or iCloud Drive.
      </Text>
      <Text variant="caption" color="textMuted">
        To renew or update oevFits, install it over this app and never delete it first: deleting it erases what is
        saved on this iPhone.
      </Text>
      <ExportBackup disabled={busy === 'restore'} onBusy={(active) => setBusy(active ? 'export' : null)} />
      <RestoreBackup disabled={busy === 'export'} onBusy={(active) => setBusy(active ? 'restore' : null)} />
    </>
  );
}
