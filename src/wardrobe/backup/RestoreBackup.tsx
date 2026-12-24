import * as DocumentPicker from 'expo-document-picker';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components';
import { discardCacheFiles } from '@/db/files';
import { radius, spacing, useTheme } from '@/theme';

import { discardBackup, inspectBackup, restoreBackup, type BackupPreview, type RestoreResult } from '../storage';
import type { BackupActionProps } from './ExportBackup';
import {
  changesAnything, describeFailures, describeGaps, describePreview, describeReadError, describeResult,
} from './messages';

type State =
  | { step: 'idle' | 'reading' }
  | { step: 'confirm'; preview: BackupPreview }
  | { step: 'restoring'; done: number; total: number }
  | { step: 'finished'; result: RestoreResult }
  | { step: 'failed'; message: string };

export function RestoreBackup({ disabled, onBusy }: BackupActionProps) {
  const [state, setState] = useState<State>({ step: 'idle' });
  // The unpacked backup takes as much space as all photos, so it must not stay behind.
  const waiting = useRef<BackupPreview | null>(null);
  const mounted = useRef(true);

  const discard = () => {
    if (waiting.current) discardBackup(waiting.current);
    waiting.current = null;
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      discard();
    };
  }, []);

  const fail = (what: string, error: unknown, message: string) => {
    console.warn(what, error);
    setState({ step: 'failed', message });
    onBusy(false);
  };

  const pick = async () => {
    onBusy(true);
    setState({ step: 'reading' });
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: 'application/zip',
        copyToCacheDirectory: true,
      });
      const uri = picked.canceled ? undefined : picked.assets[0]?.uri;
      if (uri === undefined) {
        setState({ step: 'idle' });
        onBusy(false);
        return;
      }
      let preview: BackupPreview;
      try {
        preview = await inspectBackup(uri);
      } finally {
        // The picker made this copy. The user's own file stays.
        discardCacheFiles([uri]);
      }
      if (!mounted.current) {
        discardBackup(preview);
        return;
      }
      waiting.current = preview;
      setState({ step: 'confirm', preview });
      AccessibilityInfo.announceForAccessibility(describePreview(preview));
    } catch (error) {
      fail('Could not read the backup', error, describeReadError(error));
    }
  };

  const cancel = () => {
    discard();
    setState({ step: 'idle' });
    onBusy(false);
  };

  const restore = async (preview: BackupPreview) => {
    // Leaving Settings must not delete the files while they are being restored.
    waiting.current = null;
    setState({ step: 'restoring', done: 0, total: 0 });
    try {
      const result = await restoreBackup(preview, (done, total) => {
        setState({ step: 'restoring', done, total });
      });
      setState({ step: 'finished', result });
      onBusy(false);
      AccessibilityInfo.announceForAccessibility(describeResult(result));
    } catch (error) {
      fail(
        'Could not restore the backup',
        error,
        'The restore stopped early. What was restored is kept. Pick the same backup again to go on.',
      );
    } finally {
      discardBackup(preview);
    }
  };

  return (
    <>
      {state.step === 'confirm' ? (
        <Confirm preview={state.preview} onRestore={() => void restore(state.preview)} onCancel={cancel} />
      ) : (
        <Button
          label="Restore from backup"
          variant="secondary"
          accessibilityHint="Pick a backup file. You see what will change before anything happens."
          disabled={disabled}
          loading={state.step === 'reading' || state.step === 'restoring'}
          onPress={() => void pick()}
        />
      )}
      {state.step === 'reading' ? (
        <Text variant="caption" color="textMuted">
          Reading the backup. This can take a minute.
        </Text>
      ) : null}
      {state.step === 'restoring' ? <Progress done={state.done} total={state.total} /> : null}
      {state.step === 'finished' ? <Finished result={state.result} /> : null}
      {state.step === 'failed' ? (
        <Text color="danger" accessibilityRole="alert">
          {state.message}
        </Text>
      ) : null}
    </>
  );
}

type ConfirmProps = { preview: BackupPreview; onRestore: () => void; onCancel: () => void };

function Confirm({ preview, onRestore, onCancel }: ConfirmProps) {
  const { colors } = useTheme();
  const gaps = describeGaps(preview);
  const useful = changesAnything(preview);
  return (
    <View style={[styles.card, { backgroundColor: colors.background }]}>
      <Text>{describePreview(preview)}</Text>
      {gaps ? (
        <Text color="danger" accessibilityRole="alert">
          {gaps}
        </Text>
      ) : null}
      {useful ? <Button label="Restore" onPress={onRestore} /> : null}
      <Button label={useful ? 'Cancel' : 'Close'} variant="quiet" onPress={onCancel} />
    </View>
  );
}

function Progress({ done, total }: { done: number; total: number }) {
  const text = total > 0 ? `Restoring ${done} of ${total}. Keep the app open.` : 'Restoring. Keep the app open.';
  return (
    <Text
      variant="caption"
      color="textMuted"
      accessibilityRole="progressbar"
      accessibilityLabel={text}
      accessibilityValue={total > 0 ? { min: 0, max: total, now: done } : undefined}
    >
      {text}
    </Text>
  );
}

function Finished({ result }: { result: RestoreResult }) {
  const failures = describeFailures(result);
  return (
    <>
      <Text variant="caption" color="textMuted">
        {describeResult(result)}
      </Text>
      {failures ? (
        <Text color="danger" accessibilityRole="alert">
          {failures}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderCurve: 'continuous' },
});
