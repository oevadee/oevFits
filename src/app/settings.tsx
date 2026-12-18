import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Screen, Segmented, Text } from '@/components';
import { TodaySettings } from '@/outfits/today/TodaySettings';
import { CategoriesSection } from '@/profile/CategoriesSection';
import { OccasionsSection } from '@/profile/OccasionsSection';
import { RemindersSection } from '@/reminders/RemindersSection';
import { UsernameSection } from '@/social/ui/UsernameSection';
import { useSyncStatus } from '@/sync';
import { SyncSection } from '@/sync/ui/SyncSection';
import { TasteSection } from '@/taste/TasteSection';
import { spacing, useTheme, type ThemePreference } from '@/theme';
import { BackupSection } from '@/wardrobe/backup/BackupSection';
import { getMissingPhotoCount, useGarments } from '@/wardrobe/storage';
import { STATUSES } from '@/wardrobe/types';

const themeOptions: readonly { value: ThemePreference; label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'Match iPhone' },
];

export default function Settings() {
  const { preference, setPreference } = useTheme();
  const signedIn = useSyncStatus().email !== null;

  return (
    <Screen scroll style={styles.content}>
      <Section title="Theme">
        <Segmented
          label="Theme"
          options={themeOptions}
          value={preference}
          onChange={setPreference}
        />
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

      <SyncSection />

      {signedIn ? (
        <Section title="Username">
          <UsernameSection />
        </Section>
      ) : null}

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

const ANY_STATUS = [...STATUSES];

function DataCheck() {
  const wardrobe = useGarments({ statuses: ANY_STATUS });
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
      <Row label="Garments" value={String(wardrobe.garments.length)} />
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
});
