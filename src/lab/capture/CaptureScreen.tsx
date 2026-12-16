import { Image } from 'expo-image';
import { Stack, usePreventRemove, useRouter } from 'expo-router';
import { isCutoutSupported } from 'garment-cutout';
import { useCallback, useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Linking, StyleSheet, View } from 'react-native';

import { Button, Screen, Text } from '@/components';
import { spacing, useTheme } from '@/theme';

import type { CaptureController } from './controller';
import { GarmentPreview } from './GarmentPreview';
import { hasUnsavedWork, type CaptureState, type Source } from './machine';
import { PICK_MESSAGES } from './messages';
import { ObjectPicker } from './ObjectPicker';
import { useCapture } from './useCapture';
import { VerdictFields } from './VerdictFields';

const TITLES: Record<CaptureState['step'], string> = {
  choose: 'Add garment',
  analyzing: 'Finding garment',
  empty: 'Nothing found',
  select: 'Choose objects',
  rendering: 'Cutting out',
  review: 'Review cutout',
  saving: 'Review cutout',
  analyzeFailed: 'Something went wrong',
  renderFailed: 'Something went wrong',
  done: 'Saved',
};

type StepProps<S extends CaptureState['step']> = {
  state: Extract<CaptureState, { step: S }>;
  capture: CaptureController;
};

export function CaptureScreen() {
  const { state, capture } = useCapture();
  const router = useRouter();
  const { step } = state;
  const title = TITLES[step];

  const allowLeaving = usePreventRemove(hasUnsavedWork(state), ({ repeat }) => {
    // While saving there is nothing to ask: the screen closes or resets by itself.
    if (step === 'saving') return;
    confirmDiscard(() => {
      capture.reset();
      repeat();
    });
  });

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/lab');
  }, [router]);

  useEffect(() => {
    if (step !== 'done') return;
    allowLeaving();
    leave();
  }, [step, allowLeaving, leave]);

  useEffect(() => {
    if (step !== 'choose') AccessibilityInfo.announceForAccessibility(title);
  }, [step, title]);

  return (
    <>
      <Stack.Screen
        options={{
          title,
          // The sheet has no back button, and swiping down is hard to discover.
          headerLeft: () => (
            <Button label="Close" variant="quiet" onPress={leave} disabled={step === 'saving'} />
          ),
        }}
      />
      <Screen scroll style={styles.screen}>
        <CurrentStep state={state} capture={capture} />
      </Screen>
    </>
  );
}

function CurrentStep({ state, capture }: { state: CaptureState; capture: CaptureController }) {
  switch (state.step) {
    case 'choose':
      return <Choose state={state} capture={capture} />;
    case 'analyzing':
      return <Working label="Looking for the garment" uri={state.photo.uri} onCancel={capture.reset} />;
    case 'rendering':
      return <Working label="Removing the background" uri={state.analysis.imageUri} onCancel={capture.reset} />;
    case 'empty':
      return (
        <Problem
          message="No garment stood out from the background. Lay it flat on a surface in a contrasting colour, in even light."
          uri={state.analysis.imageUri}
          source={state.photo.source}
          capture={capture}
        />
      );
    case 'analyzeFailed':
    case 'renderFailed':
      return (
        <Problem
          message={state.message}
          uri={state.photo.uri}
          source={state.photo.source}
          capture={capture}
          onRetry={capture.retry}
        />
      );
    case 'select':
      return <Select state={state} capture={capture} />;
    case 'review':
    case 'saving':
      return <Review state={state} capture={capture} />;
    case 'done':
      return null;
  }
}

function Choose({ state, capture }: StepProps<'choose'>) {
  const { picking, problem, justSaved } = state;
  const supported = isCutoutSupported();
  return (
    <View style={styles.centered}>
      {justSaved ? <Text>Saved. Ready for the next one.</Text> : null}
      <Text color="textMuted">
        One garment, laid flat on a surface in a contrasting colour, in even light.
      </Text>
      {problem ? (
        <Text color="danger" accessibilityRole="alert">
          {PICK_MESSAGES[problem]}
        </Text>
      ) : null}
      {problem === 'permission-denied' ? (
        <Button label="Open Settings" variant="secondary" onPress={() => void Linking.openSettings()} />
      ) : null}
      <Button
        label="Take photo"
        onPress={() => void capture.pick('camera')}
        disabled={picking || !supported}
      />
      <Button
        label="Choose from library"
        variant="secondary"
        onPress={() => void capture.pick('library')}
        disabled={picking}
      />
      {supported ? null : (
        <Text variant="caption" color="textMuted">
          The simulator has no camera and uses a stand-in shape instead of a real cutout.
        </Text>
      )}
    </View>
  );
}

function Working({ label, uri, onCancel }: { label: string; uri: string; onCancel: () => void }) {
  const { colors } = useTheme();
  return (
    <>
      <Photo uri={uri} dimmed />
      <View style={styles.status}>
        <ActivityIndicator color={colors.accent} />
        <Text>{label}</Text>
      </View>
      <Button label="Cancel" variant="quiet" onPress={onCancel} />
    </>
  );
}

type ProblemProps = {
  message: string;
  uri: string;
  source: Source;
  capture: CaptureController;
  onRetry?: () => void;
};

function Problem({ message, uri, source, capture, onRetry }: ProblemProps) {
  const fromCamera = source === 'camera';
  return (
    <>
      <Photo uri={uri} />
      <Text accessibilityRole="alert">{message}</Text>
      {onRetry ? <Button label="Try again" onPress={onRetry} /> : null}
      <Button
        label={fromCamera ? 'Retake photo' : 'Choose another photo'}
        variant={onRetry ? 'secondary' : 'primary'}
        onPress={() => void capture.retake(source)}
      />
      <Button
        label={fromCamera ? 'Choose from library' : 'Take photo'}
        variant="quiet"
        disabled={!fromCamera && !isCutoutSupported()}
        onPress={() => void capture.retake(fromCamera ? 'library' : 'camera')}
      />
    </>
  );
}

function Select({ state, capture }: StepProps<'select'>) {
  const { analysis, selected } = state;
  return (
    <>
      <Text color="textMuted">Tap anything that does not belong to the garment.</Text>
      <ObjectPicker
        analysis={analysis}
        selected={selected}
        onTap={(point) => void capture.tap(point)}
        onToggle={capture.toggle}
      />
      <Button
        label="Continue"
        onPress={capture.confirm}
        disabled={selected.length === 0}
        accessibilityHint={selected.length === 0 ? 'Select at least one object first' : undefined}
      />
      <Button label="Start over" variant="quiet" onPress={capture.reset} />
    </>
  );
}

function Review({ state, capture }: StepProps<'review' | 'saving'>) {
  const { analysis, render, draft } = state;
  const saving = state.step === 'saving';
  const blocked = saving || draft.verdict === null;
  const hint = draft.verdict === null ? 'Choose a verdict first' : undefined;
  return (
    <>
      <GarmentPreview cutoutUri={render.cutout.uri} originalUri={analysis.imageUri} />
      {analysis.instances.length > 1 ? (
        <Button label="Change objects" variant="quiet" disabled={saving} onPress={capture.reselect} />
      ) : null}
      <VerdictFields value={draft} onChange={capture.edit} disabled={saving} />
      {state.step === 'review' && state.saveError ? (
        <Text color="danger" accessibilityRole="alert">
          {state.saveError}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Button
          label="Save"
          onPress={() => capture.save(false)}
          disabled={blocked}
          loading={state.step === 'saving' && !state.another}
          accessibilityHint={hint}
        />
        <Button
          label="Save and add another"
          variant="secondary"
          onPress={() => capture.save(true)}
          disabled={blocked}
          loading={state.step === 'saving' && state.another}
          accessibilityHint={hint}
        />
        <Button
          label="Discard"
          variant="quiet"
          disabled={saving}
          onPress={() => confirmDiscard(capture.reset)}
        />
      </View>
    </>
  );
}

function Photo({ uri, dimmed = false }: { uri: string; dimmed?: boolean }) {
  return (
    <Image
      source={{ uri }}
      contentFit="contain"
      accessible
      accessibilityRole="image"
      accessibilityLabel="Your photo"
      style={[styles.photo, dimmed && styles.dimmed]}
    />
  );
}

function confirmDiscard(onDiscard: () => void) {
  Alert.alert('Discard this cutout?', 'It has not been saved.', [
    { text: 'Keep reviewing', style: 'cancel' },
    { text: 'Discard', style: 'destructive', onPress: onDiscard },
  ]);
}

const styles = StyleSheet.create({
  screen: { gap: spacing.md },
  centered: { flex: 1, justifyContent: 'center', gap: spacing.md },
  photo: { width: '100%', aspectRatio: 1 },
  dimmed: { opacity: 0.5 },
  status: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.sm },
  actions: { gap: spacing.sm },
});
