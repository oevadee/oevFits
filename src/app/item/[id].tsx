import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { Button, EmptyState, Screen, Text } from '@/components';
import { GarmentPreview } from '@/lab/capture/GarmentPreview';
import { formatBytes } from '@/lab/capture/labels';
import type { Draft } from '@/lab/capture/machine';
import { VerdictFields } from '@/lab/capture/VerdictFields';
import { deleteLabItem, getLabItem, resolveUri, updateLabItem, type LabItemPatch } from '@/lab/storage';
import type { LabItem } from '@/lab/types';
import { spacing, useTheme } from '@/theme';

type Loaded = { status: 'loading' | 'missing' | 'failed' } | { status: 'ready'; item: LabItem };

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });

  useEffect(() => {
    let current = true;
    getLabItem(id).then(
      (item) => current && setLoaded(item ? { status: 'ready', item } : { status: 'missing' }),
      () => current && setLoaded({ status: 'failed' }),
    );
    return () => {
      current = false;
    };
  }, [id]);

  return (
    <>
      <Stack.Screen options={{ title: 'Garment' }} />
      <Screen scroll style={styles.screen}>
        {loaded.status === 'ready' ? (
          <Details key={loaded.item.id} item={loaded.item} />
        ) : loaded.status === 'loading' ? (
          <ActivityIndicator color={colors.accent} accessibilityLabel="Loading" />
        ) : (
          <EmptyState
            title={loaded.status === 'missing' ? 'This garment is gone' : 'This garment could not be loaded'}
            body="Go back and open it again from the list."
          />
        )}
      </Screen>
    </>
  );
}

function Details({ item }: { item: LabItem }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>({
    verdict: item.verdict,
    scenario: item.scenario,
    note: item.note,
  });
  const [problem, setProblem] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const note = useRef<{ typed: string; saved: string | null }>({ typed: item.note, saved: item.note });

  const save = async (patch: LabItemPatch) => {
    try {
      await updateLabItem(item.id, patch);
      setProblem(null);
    } catch {
      // Lets the next blur, or leaving the screen, try the note again.
      if (patch.note !== undefined) note.current.saved = null;
      setProblem('Your change was not saved. Try again.');
    }
  };

  const saveNote = () => {
    const { typed, saved } = note.current;
    if (typed === saved) return;
    note.current.saved = typed;
    void save({ note: typed.trim() });
  };

  // Going back can close the screen before the note field loses focus.
  const saveNoteRef = useRef(saveNote);
  useEffect(() => {
    saveNoteRef.current = saveNote;
  });
  useEffect(() => () => saveNoteRef.current(), []);

  const change = ({ verdict, ...rest }: Partial<Draft>) => {
    setDraft((previous) => ({ ...previous, ...rest, ...(verdict && { verdict }) }));
    if (rest.note !== undefined) note.current.typed = rest.note;
    if (verdict) void save({ verdict });
    if (rest.scenario) void save({ scenario: rest.scenario });
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteLabItem(item.id);
      note.current.saved = note.current.typed;
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch {
      setDeleting(false);
      setProblem('This garment was not deleted. Try again.');
    }
  };

  const confirmRemove = () =>
    Alert.alert('Delete this garment?', 'The cutout, photo and note are removed for good.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void remove() },
    ]);

  return (
    <>
      <GarmentPreview
        cutoutUri={resolveUri(item.cutoutPath)}
        originalUri={resolveUri(item.originalPath)}
      />
      <VerdictFields value={draft} onChange={change} onNoteBlur={saveNote} disabled={deleting} />
      {problem ? (
        <Text color="danger" accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
      <View style={styles.details}>
        <Text variant="heading">Technical details</Text>
        {technicalDetails(item).map(([label, value]) => (
          <View key={label} accessible accessibilityLabel={`${label}: ${value}`} style={styles.detail}>
            <Text variant="caption" color="textMuted">
              {label}
            </Text>
            <Text variant="caption" style={styles.value}>
              {value}
            </Text>
          </View>
        ))}
      </View>
      <Button label="Delete garment" variant="danger" onPress={confirmRemove} loading={deleting} />
    </>
  );
}

function technicalDetails(item: LabItem): [label: string, value: string][] {
  const { webpBytes, webpKeptAlpha } = item;
  return [
    ['Size', `${item.width} × ${item.height} px`],
    ['Stored as', item.format === 'webp' ? 'WebP' : 'PNG'],
    ['PNG', formatBytes(item.pngBytes)],
    ['WebP', webpBytes === null ? 'Conversion failed' : formatBytes(webpBytes)],
    ['WebP kept transparency', webpKeptAlpha === null ? 'Not tested' : webpKeptAlpha ? 'Yes' : 'No'],
    ['Objects found', String(item.instanceCount)],
    ['Finding the garment', `${Math.round(item.analyzeMs)} ms`],
    ['Creating the cutout', `${Math.round(item.renderMs)} ms`],
  ];
}

const styles = StyleSheet.create({
  screen: { gap: spacing.lg },
  details: { gap: spacing.sm },
  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  value: { flexShrink: 1, textAlign: 'right' },
});
