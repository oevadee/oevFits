import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Screen, Segmented, Text } from '@/components';
import { TodaySettings } from '@/outfits/today/TodaySettings';
import { CategoriesSection } from '@/profile/CategoriesSection';
import { OccasionsSection } from '@/profile/OccasionsSection';
import { RemindersSection } from '@/reminders/RemindersSection';
import { useDisplayName } from '@/profile/name';
import { useMyAccount } from '@/social/friends/store';
import { Avatar } from '@/social/ui/Avatar';
import { useSyncStatus } from '@/sync';
import { SyncSection } from '@/sync/ui/SyncSection';
import { needsOwner, needsSignIn } from '@/sync/ui/words';
import { TasteSection } from '@/taste/TasteSection';
import { minTouch, radius, spacing, useTheme, type ThemePreference } from '@/theme';
import { AccentThemePicker } from '@/theme/AccentThemePicker';
import { BackupSection } from '@/wardrobe/backup/BackupSection';
import { getMissingPhotoCount, useGarmentCounts } from '@/wardrobe/storage';
import { ANY_STATUS } from '@/wardrobe/types';

const themeOptions: readonly { value: ThemePreference; label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'Match iPhone' },
];

export default function Settings() {
  const { preference, setPreference } = useTheme();
  const status = useSyncStatus();
  const signedIn = status.configured && !needsSignIn(status);

  return (
    <Screen scroll style={styles.content}>
      {signedIn ? <AccountRow /> : null}

      <Section title="Theme">
        <Segmented
          label="Theme"
          options={themeOptions}
          value={preference}
          onChange={setPreference}
        />
        <AccentThemePicker />
      </Section>

      <Section title="Today">
        <TodaySettings />
      </Section>

      <Section title="Categories">
        <CategoriesSection />
      </Section>

      <Section title="Occasions">
        <OccasionsSection />
      </Section>

      <Section title="Your taste">
        <TasteSection />
      </Section>

      {/* Signed in, it lives on the account page. */}
      {signedIn ? null : <SyncSection />}

      <Section title="Reminders">
        <RemindersSection />
      </Section>

      <Section title="Backup">
        <BackupSection />
      </Section>

      <Section title="Data check">
        <DataCheck />
      </Section>
    </Screen>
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

/** Opens the account page: picture, username, sign-in. */
function AccountRow() {
  const router = useRouter();
  const { colors } = useTheme();
  const status = useSyncStatus();
  const account = useMyAccount();
  const displayName = useDisplayName();
  const attention = needsOwner(status, Date.now());
  const name = displayName || account?.displayName || (account ? `@${account.username}` : status.email ?? 'Account');
  const handle = account ? `@${account.username}` : '';
  const detail = [handle, status.email ?? ''].find((line) => line && line !== name) ?? '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={['Account', name, attention ? 'cloud sync needs you' : ''].filter(Boolean).join(', ')}
      onPress={() => router.push('/account')}
      style={({ pressed }) => [styles.account, { backgroundColor: colors.surface }, pressed && styles.pressed]}
    >
      <Avatar person={{ username: account?.username ?? '', displayName: name, avatarPath: account?.avatarPath ?? null }} size={44} />
      <View style={styles.grow}>
        <Text numberOfLines={1} style={styles.bold}>
          {name}
        </Text>
        {detail ? (
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>
      {attention ? <View style={[styles.dot, { backgroundColor: colors.danger }]} /> : null}
      <Image source="sf:chevron.right" tintColor={colors.textMuted} style={styles.chevron} />
    </Pressable>
  );
}

function DataCheck() {
  const wardrobe = useGarmentCounts({ statuses: ANY_STATUS });
  const { colors } = useTheme();
  const [missing, setMissing] = useState<number | 'failed' | null>(null);

  useEffect(() => {
    let active = true;
    getMissingPhotoCount().then(
      (count) => active && setMissing(count),
      (error: unknown) => {
        console.error('Could not check the saved data', error);
        if (active) setMissing('failed');
      },
    );
    return () => {
      active = false;
    };
  }, []);

  if (missing === null || wardrobe.loading) {
    return <ActivityIndicator color={colors.textMuted} accessibilityLabel="Checking your data" />;
  }
  if (missing === 'failed' || wardrobe.error) return <Text color="danger">Your saved data could not be read.</Text>;

  return (
    <View style={styles.rows}>
      <Row label="Garments" value={String(wardrobe.total)} />
      <Row label="Missing photos" value={missing === 0 ? 'None' : String(missing)} alert={missing > 0} />
    </View>
  );
}

function Row({ label, value, alert = false }: { label: string; value: string; alert?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.row}>
      <Text color="textMuted" style={styles.rowLabel}>
        {label}
      </Text>
      <Text color={alert ? 'danger' : 'text'}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.xl },
  section: { gap: spacing.md },
  rows: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.md },
  rowLabel: { flex: 1 },
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouch,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  pressed: { opacity: 0.6 },
  grow: { flex: 1 },
  bold: { fontWeight: '600' },
  dot: { width: 8, height: 8, borderRadius: radius.full },
  chevron: { width: 14, height: 14 },
});
