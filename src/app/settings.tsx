import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button, Settings, SettingsCard, Text } from '@/components';
import { TodaySettings } from '@/outfits/today/TodaySettings';
import { CategoriesSection } from '@/profile/CategoriesSection';
import { OccasionsSection } from '@/profile/OccasionsSection';
import { RemindersSection } from '@/reminders/RemindersSection';
import { usePerson } from '@/social/account/profile';
import { OwnProfileForm } from '@/social/ui/OwnProfileForm';
import { useAccountSettings } from '@/sync/ui/accountSettings';
import { TasteSection } from '@/taste/TasteSection';
import { spacing, useTheme } from '@/theme';
import { BackupSection } from '@/wardrobe/backup/BackupSection';
import { getMissingPhotoCount, useGarmentCounts } from '@/wardrobe/storage';
import { ANY_STATUS } from '@/wardrobe/types';

export default function SettingsScreen() {
  const person = usePerson();
  const account = useAccountSettings();
  return (
    <Settings
      profile={
        person !== null ? (
          <SettingsCard title="Profile" icon="person">
            {person ? <OwnProfileForm /> : <Text color="textMuted">Your profile loads when you are online.</Text>}
          </SettingsCard>
        ) : null
      }
      data={
        <SettingsCard title="Your data" icon="externaldrive">
          <BackupSection />
          <DataCheck />
        </SettingsCard>
      }
      account={account}
      version={`oevFits ${Constants.expoConfig?.version ?? ''}`.trim()}
    >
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

      <SettingsCard title="Reminders on this iPhone" icon="bell">
        <RemindersSection />
      </SettingsCard>
    </Settings>
  );
}

function DataCheck() {
  const wardrobe = useGarmentCounts({ statuses: ANY_STATUS });
  const { colors } = useTheme();
  const [missing, setMissing] = useState<number | 'failed' | null>(null);
  const [attempt, setAttempt] = useState(0);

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
  }, [attempt]);

  const retry = () => {
    setMissing(null);
    setAttempt((count) => count + 1);
    wardrobe.retry();
  };

  if (missing === null || wardrobe.loading) {
    return <ActivityIndicator color={colors.textMuted} accessibilityLabel="Checking your data" />;
  }
  if (missing === 'failed' || wardrobe.error) {
    return (
      <>
        <Text color="danger">Your saved data could not be read.</Text>
        <Button label="Try again" accessibilityLabel="Check your data again" variant="secondary" onPress={retry} />
      </>
    );
  }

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
  rows: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.md },
  rowLabel: { flex: 1 },
});
