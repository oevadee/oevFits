import { draftDetails } from '@oevfits/core/wardrobe/form/details';
import { CATEGORIES, type Category } from '@oevfits/core/wardrobe/types';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, confirmDiscard, FooterScreen, StepHeader } from '@/components';
import { useEnabledCategories } from '@/profile/useCategories';

import { GarmentForm } from '../form/GarmentForm';
import { addGarment } from '../storage';
import { CategoryGrid } from './CategoryGrid';
import type { Flow } from './controller';
import { FlowSteps, STEP_TITLES, useStepAnnouncements } from './FlowSteps';
import { GarmentStage } from './GarmentStage';
import { LookPicker } from './LookPicker';
import { hasUnsavedWork, type FlowState } from './machine';
import { useFlow } from './useFlow';

export function AddScreen() {
  const params = useLocalSearchParams<{ category?: string }>();
  const [known] = useState(() => CATEGORIES.find((category) => category === params.category) ?? null);
  const { state, flow } = useFlow(known, addGarment);
  const [leaving, setLeaving] = useState(false);
  const router = useRouter();
  const { step } = state;
  useStepAnnouncements(state);

  const allowLeaving = usePreventRemove(hasUnsavedWork(state) && !leaving, ({ repeat }) => {
    // While saving there is nothing to ask: the screen closes or moves on by itself.
    if (step === 'saving') return;
    confirmDiscard('Discard this garment?', 'It has not been saved.', () => {
      setLeaving(true);
      repeat();
    });
  });

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);

  useEffect(() => {
    if (step !== 'done') return;
    allowLeaving();
    leave();
  }, [step, allowLeaving, leave]);

  const savedAnother = state.step === 'camera' && state.notice === 'saved';
  useEffect(() => {
    if (!savedAnother && step !== 'done') return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [savedAnother, step]);

  const closeCamera = () => {
    // Without a grid behind it, closing the camera means leaving.
    if (known !== null && state.step === 'camera' && !state.back) leave();
    else flow.closeCamera();
  };

  return (
    <View style={styles.fill}>
      {step === 'camera' ? null : (
        <StepHeader
          title={STEP_TITLES[step]}
          left={<Button label="Close" variant="quiet" onPress={leave} disabled={step === 'saving'} />}
        />
      )}
      <CurrentStep state={state} flow={flow} onCloseCamera={closeCamera} />
    </View>
  );
}

function CurrentStep({ state, flow, onCloseCamera }: { state: FlowState; flow: Flow; onCloseCamera: () => void }) {
  switch (state.step) {
    case 'category':
      return <ChooseCategory onChoose={(category: Category) => flow.chooseCategory(category)} />;
    case 'review':
    case 'saving':
      return <Review state={state} flow={flow} />;
    case 'done':
      return null;
    default:
      return <FlowSteps state={state} flow={flow} onCloseCamera={onCloseCamera} />;
  }
}

function ChooseCategory({ onChoose }: { onChoose: (category: Category) => void }) {
  return <CategoryGrid categories={useEnabledCategories()} onChoose={onChoose} />;
}

function Review({ state, flow }: { state: Extract<FlowState, { step: 'review' | 'saving' }>; flow: Flow }) {
  const { cutout, category, edits, analysis } = state;
  const saving = state.step === 'saving';
  const busy = saving || state.pending !== null;
  // The one that is saving shows its spinner instead of fading.
  const closing = state.step === 'saving' && !state.another;
  const adding = state.step === 'saving' && state.another;
  return (
    <FooterScreen
      error={state.step === 'review' ? state.saveError : null}
      actions={[
        {
          label: 'Save and close',
          onPress: () => flow.save(false),
          disabled: busy && !closing,
          loading: closing,
        },
        {
          label: 'Save and add another',
          primary: true,
          onPress: () => flow.save(true),
          disabled: busy && !adding,
          loading: adding,
        },
      ]}
    >
      <GarmentStage uri={cutout.files.cutoutUri} cutout={cutout.files} category={category}>
        <Button label="Retake" variant="quiet" onPress={flow.retake} disabled={saving} />
        {analysis.instances.length > 1 ? (
          <Button label="Change objects" variant="quiet" onPress={flow.reselect} disabled={saving} />
        ) : null}
      </GarmentStage>
      <LookPicker state={state} flow={flow} />
      <GarmentForm
        value={draftDetails(category, cutout.colors, edits)}
        onChange={flow.edit}
        onResetColors={edits.colors ? flow.resetColors : undefined}
        disabled={saving}
      />
    </FooterScreen>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
