import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { Button, confirmDeleteAccount, Text, type SettingsAccount } from '@/components';

import { deleteAccount, otherApps, signOut, syncNow, useSyncStatus, type DeleteResult } from '..';
import { describeStatus, needsSignIn, PROBLEMS, timeAgo } from './words';

const NOT_DELETED: Record<Exclude<DeleteResult, 'ok'>, string> = {
  offline: 'No connection. Your account was not deleted. Try again once you are online.',
  unavailable: 'The cloud did not answer. Your account was not deleted. Try again later.',
};

/** The account part of Settings, with cloud sync. Undefined in a build without cloud settings. */
export function useAccountSettings(): SettingsAccount | undefined {
  const status = useSyncStatus();
  const router = useRouter();
  const [busy, setBusy] = useState<SettingsAccount['busy']>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const remove = async () => {
    setBusy('deleting');
    setProblem(null);
    // Without an answer nothing is lost elsewhere: the cloud keeps a login that another app uses.
    const others = await otherApps();
    setBusy(null);
    const choice = await confirmDeleteAccount({
      app: 'oevFits',
      message:
        'Your clothes, photos, outfits and ratings are deleted for good, in the cloud and on this phone. Export a backup first if you may want them back.',
      others,
    });
    if (choice === 'cancel') return;
    setBusy('deleting');
    const result = await deleteAccount(choice === 'everywhere').catch(() => 'unavailable' as const);
    setBusy(null);
    // After it worked, the welcome screen takes over.
    if (result !== 'ok') setProblem(NOT_DELETED[result]);
  };

  const leave = async () => {
    setBusy('signing-out');
    setProblem(null);
    try {
      await signOut();
    } catch {
      setProblem('You were not signed out. Try again.');
    } finally {
      setBusy(null);
    }
  };
  const confirmLeaving = () =>
    Alert.alert(
      'Sign out?',
      'Your clothes stay on this phone. Changes that are still waiting are not uploaded until you sign in again.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => void leave() },
      ],
    );

  if (!status.configured) return undefined;
  if (needsSignIn(status)) {
    return {
      email: null,
      signInNote:
        status.problem === 'signed-out'
          ? PROBLEMS['signed-out']
          : 'Keeps a copy of your wardrobe in your own cloud, so a new phone gets everything back.',
      onSignIn: () => router.navigate('/sign-in'),
    };
  }
  return {
    email: status.email,
    onSignOut: confirmLeaving,
    onDelete: () => void remove(),
    busy,
    problem,
    children: <SyncState isLeaving={busy !== null} />,
  };
}

function SyncState({ isLeaving }: { isLeaving: boolean }) {
  const status = useSyncStatus();
  const { running, problem, lastSyncedAt } = status;
  const now = useNow();
  const words = describeStatus(status);
  return (
    <>
      {words ? <Text>{words}</Text> : null}
      {/* While it tries again, the last problem may already be over. */}
      {problem && !running ? <Text color={problem === 'offline' ? 'textMuted' : 'text'}>{PROBLEMS[problem]}</Text> : null}
      {lastSyncedAt === null ? null : (
        <Text variant="caption" color="textMuted">
          Last synced {timeAgo(lastSyncedAt, now)}
        </Text>
      )}
      <Button label="Sync now" variant="soft" loading={running} disabled={isLeaving} onPress={() => void syncNow()} />
    </>
  );
}

/** Keeps "5 minutes ago" true while Settings stays open. */
function useNow() {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(timer);
  }, []);
  // eslint-disable-next-line react-hooks/purity -- It renders again every minute to read it.
  return Date.now();
}
