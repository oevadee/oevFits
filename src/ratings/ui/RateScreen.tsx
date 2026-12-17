import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Keyboard, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, EmptyState, Segmented, StepHeader, Text } from '@/components';
import { deleteRating, saveRating, useWornDay } from '@/ratings/storage';
import { radius, spacing, type, useTheme } from '@/theme';
import type { Garment } from '@/wardrobe/types';

import type { WornDay } from '../types';
import { isDate } from './dates';
import { DaySummary } from './DaySummary';
import { complete, draftOf, isChanged } from './draft';
import { ScoreScale } from './ScoreScale';
import { useGarmentsOf } from './useGarmentsOf';
import { SCALES, WARMTH } from './words';

const MAX_NOTE = 500;

export function RateScreen() {
  const params = useLocalSearchParams<{ date: string }>();
  const date = isDate(params.date) ? params.date : '';
  const { day, loading, error, retry } = useWornDay(date);
  const { garmentsOf } = useGarmentsOf();
  const { colors } = useTheme();
  const leave = useLeave();

  // Another outfit on the same day is another rating.
  if (day) return <RatingForm key={day.wearId} day={day} garments={garmentsOf(day)} />;
  return (
    <Frame left={<Button label="Close" variant="quiet" onPress={leave} />}>
      {loading ? (
        <ActivityIndicator color={colors.textMuted} accessibilityLabel="Loading" style={styles.fill} />
      ) : error ? (
        <EmptyState
          title="This day could not be loaded"
          action={{ label: 'Try again', onPress: retry }}
        />
      ) : (
        <EmptyState
          title="No outfit on this day"
          body="Choose an outfit on Today first. You can rate it in the evening."
          action={{ label: 'Go back', onPress: leave }}
        />
      )}
    </Frame>
  );
}

function RatingForm({ day, garments }: { day: WornDay; garments: readonly Garment[] }) {
  const { colors, scheme } = useTheme();
  const leave = useLeave();
  const saved = draftOf(day.rating);
  const [draft, setDraft] = useState(saved);
  const [status, setStatus] = useState<'editing' | 'saving' | 'removing' | 'done'>('editing');
  const [problem, setProblem] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);
  // State updates too late to stop a second tap in the same frame.
  const busy = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const writing = useRef(false);

  const rating = complete(draft);
  const changed = isChanged(draft, saved);
  const waiting = status !== 'editing';

  const allowLeaving = usePreventRemove(changed && status !== 'done' && !discarding, ({ repeat }) => {
    if (waiting) return;
    Alert.alert('Discard your rating?', 'What you filled in has not been saved.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setDiscarding(true);
          repeat();
        },
      },
    ]);
  });

  useEffect(() => {
    if (status !== 'done') return;
    allowLeaving();
    leave();
    // Runs once, after saving.
  }, [status]);

  // The space for the keyboard comes first. Then the whole note can move above it.
  const showNote = () => {
    if (writing.current) scroll.current?.scrollToEnd({ animated: true });
  };
  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidShow', showNote);
    return () => subscription.remove();
  }, []);

  const run = async (next: 'saving' | 'removing', work: () => Promise<boolean>) => {
    if (busy.current) return;
    busy.current = true;
    setStatus(next);
    setProblem(null);
    try {
      if (await work()) {
        setStatus('done');
        return;
      }
      setProblem('This outfit was changed, so it can no longer be rated.');
    } catch (error) {
      console.error('Could not change the rating', error);
      setProblem(next === 'saving' ? 'Your rating was not saved. Try again.' : 'Your rating was not removed. Try again.');
    }
    busy.current = false;
    setStatus('editing');
  };
  const save = () => {
    if (rating) void run('saving', () => saveRating(day.wearId, rating));
  };
  const remove = () =>
    Alert.alert('Remove this rating?', 'The outfit stays in your history.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          void run('removing', async () => {
            await deleteRating(day.wearId);
            return true;
          }),
      },
    ]);

  return (
    <Frame left={<Button label="Cancel" variant="quiet" onPress={leave} disabled={waiting} />}>
      <ScrollView
        ref={scroll}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={styles.content}
      >
        <DaySummary day={day} garments={garments} />
        {SCALES.map(({ key, label, words }) => (
          <ScoreScale
            key={key}
            label={label}
            words={words}
            value={draft[key]}
            disabled={waiting}
            onChange={(score) => setDraft((current) => ({ ...current, [key]: score }))}
          />
        ))}
        <View style={styles.field}>
          <Text style={styles.label}>Warmth</Text>
          <Segmented
            label="Warmth"
            options={WARMTH}
            value={draft.warmth ?? null}
            disabled={waiting}
            onChange={(warmth) => setDraft((current) => ({ ...current, warmth }))}
          />
        </View>
        <TextInput
          accessibilityLabel="Note, optional"
          accessibilityState={{ disabled: waiting }}
          editable={!waiting}
          multiline
          maxLength={MAX_NOTE}
          placeholder="Note, optional"
          placeholderTextColor={colors.textMuted}
          keyboardAppearance={scheme}
          selectionColor={colors.accent}
          value={draft.note}
          onChangeText={(note) => setDraft((current) => ({ ...current, note }))}
          onFocus={() => {
            writing.current = true;
          }}
          onBlur={() => {
            writing.current = false;
          }}
          // It grows with the text.
          onContentSizeChange={showNote}
          style={[styles.note, { color: colors.text, backgroundColor: colors.surface }]}
        />
        {day.rating ? (
          <Button
            label="Remove rating"
            variant="danger"
            onPress={remove}
            loading={status === 'removing'}
            disabled={status === 'saving'}
          />
        ) : null}
      </ScrollView>
      <SafeAreaView edges={['bottom']} style={[styles.footer, { borderColor: colors.line }]}>
        {problem ? (
          <Text color="danger" accessibilityRole="alert">
            {problem}
          </Text>
        ) : null}
        <Button
          label="Save"
          onPress={save}
          loading={status === 'saving'}
          disabled={status === 'removing' || (!waiting && (!rating || !changed))}
          accessibilityHint={
            !rating ? 'Choose look, feel, comfort and warmth first' : changed ? undefined : 'Nothing has changed yet'
          }
        />
      </SafeAreaView>
    </Frame>
  );
}

function Frame({ left, children }: { left: ReactNode; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <StepHeader title="Rate outfit" left={left} />
      {children}
    </View>
  );
}

function useLeave() {
  const router = useRouter();
  return () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md },
  field: { gap: spacing.sm },
  label: { fontWeight: '600' },
  note: {
    minHeight: 72,
    padding: spacing.md,
    paddingTop: spacing.md,
    borderRadius: radius.md,
    fontSize: type.body.fontSize,
    textAlignVertical: 'top',
  },
  footer: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
