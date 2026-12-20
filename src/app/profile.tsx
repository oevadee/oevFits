import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { ActionSheetIOS, Pressable, StyleSheet, View } from 'react-native';

import { Button, Screen, Text } from '@/components';
import { useDisplayName } from '@/profile/name';
import { pickAndSetAvatar, removeAvatar, type AvatarResult, type AvatarSource } from '@/social/account/avatar';
import { useFriends } from '@/social/friends/store';
import { PROBLEM_WORDS } from '@/social/problems';
import { Avatar } from '@/social/ui/Avatar';
import { UsernameForm } from '@/social/ui/UsernameForm';
import { UsernameSection } from '@/social/ui/UsernameSection';
import { useSyncStatus } from '@/sync';
import { needsOwner, needsSignIn } from '@/sync/ui/words';
import { minTouch, radius, spacing, useTheme } from '@/theme';

/** The owner's profile: picture and username, and the way into Settings, where everything else lives. */
export default function ProfileScreen() {
  const status = useSyncStatus();
  const signedIn = status.configured && !needsSignIn(status);
  return (
    <Screen scroll style={styles.content}>
      {signedIn ? (
        <>
          <Profile />
          <Section title="Username">
            <UsernameSection />
          </Section>
        </>
      ) : status.configured ? (
        <SignedOut />
      ) : null}
      <SettingsRow />
    </Screen>
  );
}

function SignedOut() {
  const router = useRouter();
  return (
    <Section title="Your profile">
      <Text color="textMuted">Sign in to pick a username and a picture that friends see.</Text>
      <Button label="Sign in" variant="secondary" onPress={() => router.navigate('/sign-in')} />
    </Section>
  );
}

/** Settings holds everything else: theme, Today, categories, sync, backup. */
function SettingsRow() {
  const router = useRouter();
  const { colors } = useTheme();
  const attention = needsOwner(useSyncStatus(), Date.now());
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={attention ? 'Settings, cloud sync needs you' : 'Settings'}
      onPress={() => router.push('/settings')}
      style={({ pressed }) => [styles.row, { backgroundColor: colors.surface }, pressed && styles.pressed]}
    >
      <Image source="sf:gearshape" tintColor={colors.accentText} style={styles.rowIcon} />
      <Text style={[styles.grow, styles.bold]}>Settings</Text>
      {attention ? <View style={[styles.dot, { backgroundColor: colors.danger }]} /> : null}
      <Image source="sf:chevron.right" tintColor={colors.textMuted} style={styles.chevron} />
    </Pressable>
  );
}

function Profile() {
  const { account } = useFriends();
  const displayName = useDisplayName();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const running = useRef(false);

  if (account === undefined) return <Text color="textMuted">Your profile loads when you are online.</Text>;
  if (account === null) {
    return (
      <Section title="Profile picture">
        <Text color="textMuted">Pick a username first. Friends see your picture next to it.</Text>
        <UsernameForm />
      </Section>
    );
  }

  const run = async (task: () => Promise<AvatarResult>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setProblem(null);
    const result = await task().catch((error: unknown) => {
      console.warn('Profile picture', error);
      return 'unavailable' as const;
    });
    running.current = false;
    setBusy(false);
    if (result !== 'ok' && result !== 'cancelled') setProblem(PROBLEM_WORDS[result]);
  };
  const choose = () => {
    const pickFrom = (source: AvatarSource) => void run(() => pickAndSetAvatar(source));
    ActionSheetIOS.showActionSheetWithOptions(
      { options: ['Take photo', 'Choose from library', 'Cancel'], cancelButtonIndex: 2 },
      (index) => {
        if (index === 0) pickFrom('camera');
        else if (index === 1) pickFrom('library');
      },
    );
  };
  const hasPicture = account.avatarPath !== null;

  return (
    <View style={styles.profile}>
      <Avatar person={{ ...account, displayName: displayName || account.displayName }} size={96} />
      <View style={styles.names} accessible>
        <Text variant="heading">{displayName || account.displayName || `@${account.username}`}</Text>
        {displayName || account.displayName ? <Text color="textMuted">@{account.username}</Text> : null}
      </View>
      <View style={styles.buttons}>
        <Button
          label={hasPicture ? 'Change photo' : 'Add photo'}
          variant="secondary"
          loading={busy}
          onPress={choose}
        />
        {hasPicture ? (
          <Button label="Remove photo" variant="quiet" disabled={busy} onPress={() => void run(removeAvatar)} />
        ) : null}
      </View>
      {problem ? (
        <Text color="danger" accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.xl },
  section: { gap: spacing.md },
  profile: { alignItems: 'center', gap: spacing.md },
  names: { alignItems: 'center', gap: spacing.xs },
  buttons: { alignSelf: 'stretch', gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouch,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  pressed: { opacity: 0.6 },
  rowIcon: { width: 22, height: 22 },
  grow: { flex: 1 },
  bold: { fontWeight: '600' },
  dot: { width: 8, height: 8, borderRadius: radius.full },
  chevron: { width: 14, height: 14 },
});
