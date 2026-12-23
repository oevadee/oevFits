import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Button, SettingsCard, Text } from '@/components';
import { spacing } from '@/theme';

import { deleteAccount, otherApps, signOut, syncNow, useSyncStatus, type DeleteResult } from '..';
import { describeStatus, needsSignIn, PROBLEMS, timeAgo } from './words';

/** The cloud part of Settings. Nothing at all in a build without cloud settings. */
export function SyncSection() {
  const status = useSyncStatus();
  if (!status.configured) return null;
  return (
    <SettingsCard title="Cloud sync" icon="icloud">
      {needsSignIn(status) ? <SignedOut expired={status.problem === 'signed-out'} /> : <SignedIn />}
    </SettingsCard>
  );
}

function SignedOut({ expired }: { expired: boolean }) {
  const router = useRouter();
  return (
    <>
      <Text color={expired ? 'text' : 'textMuted'}>
        {expired
          ? PROBLEMS['signed-out']
          : 'Keeps a copy of your wardrobe in your own cloud, so a new phone gets everything back.'}
      </Text>
      <Button label="Sign in" variant="secondary" onPress={() => router.navigate('/sign-in')} />
    </>
  );
}

function SignedIn() {
  const status = useSyncStatus();
  const { email, running, problem, lastSyncedAt } = status;
  const now = useNow();
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notDeleted, setNotDeleted] = useState<Exclude<DeleteResult, 'ok'> | null>(null);
  const words = describeStatus(status);

  const remove = async (everywhere: boolean) => {
    setDeleting(true);
    setNotDeleted(null);
    const result = await deleteAccount(everywhere).catch(() => 'unavailable' as const);
    setDeleting(false);
    // After it worked, the welcome screen takes over.
    if (result !== 'ok') setNotDeleted(result);
  };
  const confirmRemove = async () => {
    setDeleting(true);
    const others = await otherApps();
    setDeleting(false);
    const what =
      'Your clothes, photos, outfits and ratings are deleted for good, in the cloud and on this phone. Export a backup first if you may want them back.';
    if (!others?.length) {
      // Without an answer nothing is lost elsewhere: the cloud keeps a login that another app uses.
      Alert.alert('Delete your account?', what, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete account', style: 'destructive', onPress: () => void remove(false) },
      ]);
      return;
    }
    const names = others.join(' and ');
    Alert.alert('Delete your account?', `${what}\n\nYou use this login for ${names} too. Keep it there, or delete everything?`, [
      { text: 'Delete only oevFits', style: 'destructive', onPress: () => void remove(false) },
      { text: `Delete ${names} too`, style: 'destructive', onPress: () => void remove(true) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const leave = async () => {
    setLeaving(true);
    setFailed(false);
    try {
      await signOut();
    } catch {
      setFailed(true);
    } finally {
      setLeaving(false);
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

  return (
    <>
      <View style={styles.status}>
        {words ? <Text>{words}</Text> : null}
        {/* While it tries again, the last problem may already be over. */}
        {problem && !running ? (
          <Text color={problem === 'offline' ? 'textMuted' : 'text'}>{PROBLEMS[problem]}</Text>
        ) : null}
        <Text variant="caption" color="textMuted">
          {email}
        </Text>
        {lastSyncedAt === null ? null : (
          <Text variant="caption" color="textMuted">
            Last synced {timeAgo(lastSyncedAt, now)}
          </Text>
        )}
      </View>
      <Button
        label="Sync now"
        variant="secondary"
        loading={running}
        disabled={leaving}
        onPress={() => void syncNow()}
      />
      {failed ? (
        <Text color="danger" accessibilityRole="alert">
          You were not signed out. Try again.
        </Text>
      ) : null}
      <Button label="Sign out" variant="quiet" loading={leaving} disabled={deleting} onPress={confirmLeaving} />
      {notDeleted ? (
        <Text color="danger" accessibilityRole="alert">
          {notDeleted === 'offline'
            ? 'No connection. Your account was not deleted. Try again once you are online.'
            : 'The cloud did not answer. Your account was not deleted. Try again later.'}
        </Text>
      ) : null}
      <Button label="Delete account" variant="danger" loading={deleting} disabled={leaving} onPress={() => void confirmRemove()} />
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
  return Date.now();
}

const styles = StyleSheet.create({
  status: { gap: spacing.xs },
});
