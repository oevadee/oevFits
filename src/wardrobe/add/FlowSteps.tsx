import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GuidedCamera } from '@/camera';
import { Button, Glass, Screen, Text } from '@/components';
import { palettes, radius, spacing, useTheme } from '@/theme';

import { ObjectPicker } from '../photo/ObjectPicker';
import type { Flow } from './controller';
import type { FlowState, Notice } from './machine';

export const STEP_TITLES: Record<FlowState['step'], string> = {
  category: 'Choose a category',
  camera: 'Take photo',
  analyzing: 'Finding garment',
  analyzeFailed: 'Something went wrong',
  empty: 'Nothing found',
  select: 'What belongs to it?',
  preparing: 'Cutting out',
  prepareFailed: 'Something went wrong',
  review: 'New garment',
  saving: 'New garment',
  done: 'Saved',
};

const NOTICES: Record<Notice, string> = {
  saved: 'Saved. Ready for the next one.',
  'picker-failed': 'Your photo library did not open. Try again.',
};

type Props = {
  /** The steps that adding a garment and replacing a photo share. */
  state: Exclude<FlowState, { step: 'category' | 'review' | 'saving' | 'done' }>;
  flow: Flow;
  onCloseCamera: () => void;
};

export function FlowSteps({ state, flow, onCloseCamera }: Props) {
  const keepPrevious = state.back ? flow.keepPrevious : undefined;
  switch (state.step) {
    case 'camera':
      // Mounted only in this step, so the camera is off while a photo is processed.
      return (
        <View style={styles.fill}>
          <GuidedCamera
            category={state.category}
            onPhoto={({ uri }) => flow.photoTaken(uri)}
            onClose={onCloseCamera}
            onPickLibrary={() => void flow.pickFromLibrary()}
          />
          {state.notice ? <Toast key={state.run} text={NOTICES[state.notice]} /> : null}
        </View>
      );
    case 'analyzing':
      return <Working label="Looking for the garment" uri={state.photo.uri} onCancel={flow.retake} />;
    case 'preparing': {
      // Without a new photo, cancelling only gives up the other choice of objects.
      const cancel = state.back?.photo === state.photo ? flow.keepPrevious : flow.retake;
      return <Working label="Removing the background" uri={state.analysis.imageUri} onCancel={cancel} />;
    }
    case 'empty':
      return (
        <Problem
          message="No garment stood out from the background. Lay it flat on a surface in a contrasting colour, in even light."
          uri={state.analysis.imageUri}
          flow={flow}
          onKeepPrevious={keepPrevious}
        />
      );
    case 'analyzeFailed':
    case 'prepareFailed':
      return (
        <Problem
          message={state.message}
          uri={state.photo.uri}
          flow={flow}
          onKeepPrevious={keepPrevious}
          canRetry
          canReselect={state.step === 'prepareFailed' && state.analysis.instances.length > 1}
        />
      );
    case 'select': {
      const none = state.selected.length === 0;
      return (
        <Screen scroll style={styles.screen}>
          <Text color="textMuted">Tick only what belongs to the garment.</Text>
          <ObjectPicker
            analysis={state.analysis}
            selected={state.selected}
            onTap={(point) => void flow.tap(point)}
            onToggle={flow.toggle}
          />
          <Button
            label="Continue"
            onPress={flow.confirm}
            disabled={none}
            accessibilityHint={none ? 'Select at least one object first' : undefined}
          />
          <Button label="Retake" variant="quiet" onPress={flow.retake} />
          {keepPrevious ? <KeepPrevious onPress={keepPrevious} /> : null}
        </Screen>
      );
    }
  }
}

/** Reads out each new step, because the screen changes without any navigation. */
export function useStepAnnouncements(state: FlowState) {
  const text =
    state.step === 'camera'
      ? state.notice && NOTICES[state.notice]
      : state.step === 'category' ? null : STEP_TITLES[state.step];
  useEffect(() => {
    if (text) AccessibilityInfo.announceForAccessibility(text);
  }, [text, state.step === 'camera' && state.run]);
}

function Working({ label, uri, onCancel }: { label: string; uri: string; onCancel: () => void }) {
  const { colors } = useTheme();
  return (
    <Screen scroll style={styles.screen}>
      <Photo uri={uri} dimmed />
      <View style={styles.status}>
        <ActivityIndicator color={colors.accentText} />
        <Text>{label}</Text>
      </View>
      <Button label="Cancel" variant="quiet" onPress={onCancel} />
    </Screen>
  );
}

type ProblemProps = {
  message: string;
  uri: string;
  flow: Flow;
  onKeepPrevious?: () => void;
  canRetry?: boolean;
  canReselect?: boolean;
};

function Problem({ message, uri, flow, onKeepPrevious, canRetry = false, canReselect = false }: ProblemProps) {
  return (
    <Screen scroll style={styles.screen}>
      <Photo uri={uri} />
      <Text accessibilityRole="alert">{message}</Text>
      {canRetry ? <Button label="Try again" onPress={flow.retry} /> : null}
      <Button label="Retake" variant={canRetry ? 'secondary' : 'primary'} onPress={flow.retake} />
      {canReselect ? <Button label="Change objects" variant="quiet" onPress={flow.reselect} /> : null}
      {onKeepPrevious ? <KeepPrevious onPress={onKeepPrevious} /> : null}
    </Screen>
  );
}

function KeepPrevious({ onPress }: { onPress: () => void }) {
  return <Button label="Keep the previous cutout" variant="quiet" onPress={onPress} />;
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

const TOAST_MS = 2000;

/** Never takes touches, so the next photo can be taken right through it. */
function Toast({ text }: { text: string }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), TOAST_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!visible) return null;
  return (
    <SafeAreaView edges={['top']} pointerEvents="none" style={styles.toastArea}>
      <Glass scheme="dark" style={styles.toast}>
        <Text variant="caption" style={styles.toastText}>
          {text}
        </Text>
      </Glass>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  screen: { gap: spacing.md },
  photo: { width: '100%', aspectRatio: 1 },
  dimmed: { opacity: 0.5 },
  status: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.sm },
  toastArea: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  toastText: { color: palettes.dark.text },
  // Below the camera's own top row.
  toast: {
    marginTop: spacing.xxl + spacing.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
  },
});
