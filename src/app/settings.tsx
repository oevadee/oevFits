import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Share, StyleSheet, View } from 'react-native';

import { Button, Screen, Segmented, Text } from '@/components';
import { buildReport, getSurvivalReport, listLabItems } from '@/lab/storage';
import { formatBytes } from '@/lab/format';
import type { SurvivalReport } from '@/lab/types';
import { spacing, useTheme, type ThemePreference } from '@/theme';
import { exportBackup, getMissingPhotoCount, useGarments } from '@/wardrobe/storage';
import { STATUSES } from '@/wardrobe/types';

const themeOptions: readonly { value: ThemePreference; label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'Match iPhone' },
];

export default function Settings() {
  const { preference, setPreference } = useTheme();
  const router = useRouter();
  const [sharing, setSharing] = useState(false);

  const share = async () => {
    setSharing(true);
    try {
      const [items, survival] = await Promise.all([listLabItems(), getSurvivalReport()]);
      await Share.share({ message: buildReport(items, survival) });
    } catch (error) {
      console.error('Could not share the report', error);
      Alert.alert('Could not share the report', 'Please try again.');
    } finally {
      setSharing(false);
    }
  };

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

      <Section title="Backup">
        <Backup />
      </Section>

      <Section title="Data check">
        <DataCheck />
      </Section>

      <Section title="Cutout lab">
        <Text color="textMuted">Your test photos, and where to try the background removal.</Text>
        <Button label="Open cutout lab" variant="secondary" onPress={() => router.navigate('/lab')} />
        <Button label="Share lab report" variant="secondary" loading={sharing} onPress={share} />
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

type BackupState =
  | { step: 'idle' | 'preparing' | 'failed' }
  | { step: 'ready'; summary: string; missingPhotos: number };

function Backup() {
  const [state, setState] = useState<BackupState>({ step: 'idle' });

  const run = async () => {
    setState({ step: 'preparing' });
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
    }
  };

  return (
    <>
      <Text color="textMuted">
        One file with all your clothes, photos and lab items. Save it to Files or iCloud Drive.
      </Text>
      <Text variant="caption" color="textMuted">
        When the weekly install runs out, rebuild over the app and never delete it: deleting it
        erases your garments.
      </Text>
      <Button
        label="Export backup"
        variant="secondary"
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

const ANY_STATUS = [...STATUSES];

function DataCheck() {
  const wardrobe = useGarments({ statuses: ANY_STATUS });
  const { colors } = useTheme();
  const [report, setReport] = useState<SurvivalReport | 'failed' | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getSurvivalReport(), getMissingPhotoCount()]).then(
      ([survival, missingPhotos]) =>
        // One number for the wardrobe and the lab.
        active && setReport({ ...survival, missingFiles: survival.missingFiles + missingPhotos }),
      (error: unknown) => {
        console.error('Could not check the saved data', error);
        if (active) setReport('failed');
      },
    );
    return () => {
      active = false;
    };
  }, []);

  if (report === null || wardrobe.loading) {
    return <ActivityIndicator color={colors.textMuted} accessibilityLabel="Checking your data" />;
  }
  if (report === 'failed' || wardrobe.error) return <Text color="danger">Your saved data could not be read.</Text>;

  return (
    <View style={styles.rows}>
      <Row label="First opened" value={new Date(report.firstLaunchAt).toLocaleDateString()} />
      <Row label="Times opened" value={String(report.launchCount)} />
      <Row label="Times the app folder moved" value={String(report.containerMoves)} />
      <Row label="Wardrobe garments" value={String(wardrobe.garments.length)} />
      <Row label="Lab garments" value={String(report.items)} />
      <Row
        label="Missing photos"
        value={report.missingFiles === 0 ? 'None' : String(report.missingFiles)}
        alert={report.missingFiles > 0}
      />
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
