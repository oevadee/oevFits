import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { ActionSheetIOS, Pressable, StyleSheet, View } from 'react-native';

import { Button, Screen, Segmented, SettingsCard, Text } from '@/components';
import { useDisplayName } from '@/profile/name';
import { useWornCount } from '@/ratings/storage';
import { pickAndSetAvatar, removeAvatar, type AvatarResult, type AvatarSource } from '@/social/account/avatar';
import { useFriends } from '@/social/friends/store';
import { PROBLEM_WORDS } from '@/social/problems';
import { Avatar } from '@/social/ui/Avatar';
import { UsernameForm } from '@/social/ui/UsernameForm';
import { UsernameSection } from '@/social/ui/UsernameSection';
import { useSyncStatus } from '@/sync';
import { needsOwner, needsSignIn } from '@/sync/ui/words';
import { minTouch, radius, spacing, useTheme, type ThemePreference } from '@/theme';
import { AccentThemePicker } from '@/theme/AccentThemePicker';
import { useGarmentCounts } from '@/wardrobe/storage';
import { ANY_STATUS } from '@/wardrobe/types';

const themeOptions: readonly { value: ThemePreference; label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'Match iPhone' },
];

/** The owner's profile: picture, username, a few numbers, the look of the app, and the way into Settings. */
export default function ProfileScreen() {
  const status = useSyncStatus();
  const signedIn = status.configured && !needsSignIn(status);
  return (
    <Screen scroll style={styles.content}>
      {signedIn ? (
        <>
          <Profile />
          <SettingsCard title="Username" icon="at">
            <UsernameSection />
          </SettingsCard>
        </>
      ) : status.configured ? (
        <SignedOut />
      ) : null}
      <ThemeCard />
      <SettingsRow />
    </Screen>
  );
}

function SignedOut() {
  const router = useRouter();
  return (
    <SettingsCard title="Your profile" icon="person.crop.circle">
      <Text color="textMuted">Sign in to pick a username and a picture that friends see.</Text>
      <Button label="Sign in" variant="secondary" onPress={() => router.navigate('/sign-in')} />
    </SettingsCard>
  );
}

/** Dark, light or the iPhone's own, and the colour of the whole app. */
function ThemeCard() {
  const { preference, setPreference } = useTheme();
  return (
    <SettingsCard title="Theme" icon="paintpalette">
      <Segmented label="Theme" options={themeOptions} value={preference} onChange={setPreference} />
      <AccentThemePicker />
    </SettingsCard>
  );
}

/** Pieces, fits worn and friends, side by side under the name. */
function Stats() {
  const { colors } = useTheme();
  const wardrobe = useGarmentCounts({ statuses: ANY_STATUS });
  const worn = useWornCount();
  const { friends } = useFriends();
  const stats = [
    { label: 'Pieces', value: wardrobe.loading ? null : wardrobe.total },
    { label: 'Fits worn', value: worn },
    { label: 'Friends', value: friends.filter((friend) => friend.state === 'friend').length },
  ];
  return (
    <View style={styles.stats}>
      {stats.map(({ label, value }) => (
        <View
          key={label}
          accessible
          accessibilityLabel={`${label}: ${value ?? 'loading'}`}
          style={[styles.stat, { backgroundColor: colors.accentSoft }]}
        >
          <Text style={[styles.statValue, { color: colors.accentText }]}>{value ?? '–'}</Text>
          <Text variant="caption" color="textMuted">
            {label}
          </Text>
        </View>
      ))}
    </View>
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
      <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
        <Image source="sf:gearshape" tintColor={colors.accentText} style={styles.rowIcon} />
      </View>
      <Text style={[styles.grow, styles.bold]}>Settings</Text>
      {attention ? <View style={[styles.dot, { backgroundColor: colors.danger }]} /> : null}
      <Image source="sf:chevron.right" tintColor={colors.textMuted} style={styles.chevron} />
    </Pressable>
  );
}

function Profile() {
  const { colors } = useTheme();
  const { account } = useFriends();
  const displayName = useDisplayName();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const running = useRef(false);

  if (account === undefined) return <Text color="textMuted">Your profile loads when you are online.</Text>;
  if (account === null) {
    return (
      <SettingsCard title="Profile picture" icon="person.crop.circle">
        <Text color="textMuted">Pick a username first. Friends see your picture next to it.</Text>
        <UsernameForm />
      </SettingsCard>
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
    <View style={[styles.profile, { backgroundColor: colors.surface }]}>
      <View style={[styles.ring, { borderColor: colors.accent }]}>
        <Avatar person={{ ...account, displayName: displayName || account.displayName }} size={96} />
      </View>
      <View style={styles.names} accessible>
        <Text variant="heading">{displayName || account.displayName || `@${account.username}`}</Text>
        {displayName || account.displayName ? <Text color="textMuted">@{account.username}</Text> : null}
      </View>
      <Stats />
      <View style={styles.buttons}>
        <Button
          label={hasPicture ? 'Change photo' : 'Add photo'}
          variant="soft"
          icon="camera"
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

const styles = StyleSheet.create({
  content: { gap: spacing.lg },
  profile: { alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl },
  ring: { padding: 3, borderWidth: 2, borderRadius: radius.full },
  stats: { flexDirection: 'row', alignSelf: 'stretch', gap: spacing.sm },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: spacing.sm + 4, borderRadius: radius.md },
  statValue: { fontSize: 22, fontWeight: '800' },
  names: { alignItems: 'center', gap: spacing.xs },
  buttons: { alignSelf: 'stretch', gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouch,
    padding: spacing.md,
    borderRadius: radius.lg,
  },
  badge: { width: 34, height: 34, borderRadius: radius.md - 2, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  rowIcon: { width: 19, height: 19 },
  grow: { flex: 1 },
  bold: { fontWeight: '600' },
  dot: { width: 8, height: 8, borderRadius: radius.full },
  chevron: { width: 14, height: 14 },
});
