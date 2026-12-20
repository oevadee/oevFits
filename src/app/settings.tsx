import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Screen, SettingsCard, Text } from '@/components';
import { TodaySettings } from '@/outfits/today/TodaySettings';
import { CategoriesSection } from '@/profile/CategoriesSection';
import { OccasionsSection } from '@/profile/OccasionsSection';
import { RemindersSection } from '@/reminders/RemindersSection';
import { SyncSection } from '@/sync/ui/SyncSection';
import { TasteSection } from '@/taste/TasteSection';
import { spacing, useTheme } from '@/theme';
import { BackupSection } from '@/wardrobe/backup/BackupSection';
import { getMissingPhotoCount, useGarmentCounts } from '@/wardrobe/storage';
import { ANY_STATUS } from '@/wardrobe/types';

export default function Settings() {
  return (
    <Screen scroll style={styles.content}>
      <SettingsCard title="Today" icon="sun.max">
        <TodaySettings />
      </SettingsCard>

      <SettingsCard title="Categories" icon="square.grid.2x2">
        <CategoriesSection />
      </SettingsCard>

      <SettingsCard title="Occasions" icon="tag">
        <OccasionsSection />
      </SettingsCard>

      <SettingsCard title="Your taste" icon="sparkles">
        <TasteSection />
      </SettingsCard>

      <SyncSection />

      <SettingsCard title="Reminders" icon="bell">
        <RemindersSection />
      </SettingsCard>

      <SettingsCard title="Backup" icon="externaldrive">
        <BackupSection />
      </SettingsCard>

      <SettingsCard title="Data check" icon="checkmark.seal">
        <DataCheck />
      </SettingsCard>
    </Screen>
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
  content: { gap: spacing.lg },
  rows: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.md },
  rowLabel: { flex: 1 },
});
