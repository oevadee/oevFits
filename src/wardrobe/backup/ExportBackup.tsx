import * as Sharing from 'expo-sharing';
import { useState } from 'react';

import { Button, Text } from '@/components';

import { formatBytes } from '../photo/format';
import { exportBackup } from '../storage';

type State =
  | { step: 'idle' | 'preparing' | 'failed' }
  | { step: 'ready'; summary: string; missingPhotos: number };

export type BackupActionProps = { disabled: boolean; onBusy: (busy: boolean) => void };

export function ExportBackup({ disabled, onBusy }: BackupActionProps) {
  const [state, setState] = useState<State>({ step: 'idle' });

  const run = async () => {
    setState({ step: 'preparing' });
    onBusy(true);
    try {
      const { uri, bytes, garments, missingPhotos } = await exportBackup();
      const count = `${garments} ${garments === 1 ? 'garment' : 'garments'}`;
      setState({ step: 'ready', summary: `Backup ready: ${count}, ${formatBytes(bytes)}.`, missingPhotos });
      await Sharing.shareAsync(uri, {
        mimeType: 'application/zip',
        UTI: 'public.zip-archive',
        dialogTitle: 'Export backup',
      });
    } catch (error) {
      console.error('Could not export the backup', error);
      setState({ step: 'failed' });
    } finally {
      onBusy(false);
    }
  };

  return (
    <>
      <Button
        label="Export backup"
        variant="secondary"
        disabled={disabled}
        loading={state.step === 'preparing'}
        onPress={() => void run()}
      />
      {state.step === 'preparing' ? (
        <Text variant="caption" color="textMuted">
          Collecting your photos. Keep the app open.
        </Text>
      ) : null}
      {state.step === 'ready' ? (
        <Text variant="caption" color="textMuted">
          {state.summary}
        </Text>
      ) : null}
      {state.step === 'ready' && state.missingPhotos > 0 ? (
        <Text color="danger" accessibilityRole="alert">
          {state.missingPhotos === 1
            ? 'One photo is missing on this iPhone and is not in the backup.'
            : `${state.missingPhotos} photos are missing on this iPhone and are not in the backup.`}{' '}
          Keep your older backups.
        </Text>
      ) : null}
      {state.step === 'failed' ? (
        <Text color="danger" accessibilityRole="alert">
          The backup was not exported. Check that your iPhone has free space and try again.
        </Text>
      ) : null}
    </>
  );
}
