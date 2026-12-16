import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Share, StyleSheet, View } from 'react-native';

import { Button, Screen, Segmented, Text } from '@/components';
import { buildReport, getSurvivalReport, listLabItems } from '@/lab/storage';
import { formatBytes } from '@/lab/format';
import type { SurvivalReport } from '@/lab/types';
import { spacing, useTheme, type ThemePreference } from '@/theme';
import { exportBackup } from '@/wardrobe/storage';
import { isCutoutSupported } from 'garment-cutout';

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
        <Text variant="caption" color="textMuted">
          When the weekly install runs out, rebuild over the app and never delete it: deleting it
          erases your garments.
        </Text>
        <Button label="Share report" variant="secondary" loading={sharing} onPress={share} />
      </Section>

      <Section title="Background removal">
        <Text color="textMuted">
          {isCutoutSupported()
            ? 'Available on this iPhone.'
            : 'Not available here. It needs a real iPhone and a full build of the app.'}
        </Text>
        <Button label="Cutout lab" variant="secondary" onPress={() => router.navigate('/lab')} />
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
  | { step: 'ready'; summary: string };

function Backup() {
  const [state, setState] = useState<BackupState>({ step: 'idle' });

  const run = async () => {
    setState({ step: 'preparing' });
    try {
      const { uri, bytes, garments } = await exportBackup();
      const count = `${garments} ${garments === 1 ? 'garment' : 'garments'}`;
      setState({ step: 'ready', summary: `Backup ready: ${count}, ${formatBytes(bytes)}.` });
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
      {state.step === 'failed' ? (
        <Text color="danger" accessibilityRole="alert">
          The backup was not exported. Check that your iPhone has free space and try again.
        </Text>
      ) : null}
    </>
  );
}

function DataCheck() {
  const { colors } = useTheme();
  const [report, setReport] = useState<SurvivalReport | 'failed' | null>(null);

  useEffect(() => {
    let active = true;
    getSurvivalReport().then(
      (next) => active && setReport(next),
      (error: unknown) => {
        console.error('Could not check the saved data', error);
        if (active) setReport('failed');
      },
    );
    return () => {
      active = false;
    };
  }, []);

  if (report === null) {
    return <ActivityIndicator color={colors.textMuted} accessibilityLabel="Checking your data" />;
  }
  if (report === 'failed') return <Text color="danger">Your saved data could not be read.</Text>;

  return (
    <View style={styles.rows}>
      <Row label="First opened" value={new Date(report.firstLaunchAt).toLocaleDateString()} />
      <Row label="Times opened" value={String(report.launchCount)} />
      <Row label="Times the app folder moved" value={String(report.containerMoves)} />
      <Row label="Lab garments saved" value={String(report.items)} />
      <Row
        label="Missing files"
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
