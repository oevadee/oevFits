import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { Button } from '@/components';

import { draftDetails } from '../form/details';
import { GarmentForm } from '../form/GarmentForm';
import { addGarment } from '../storage';
import { CATEGORIES, type Category } from '../types';
import { CategoryGrid } from './CategoryGrid';
import type { Flow } from './controller';
import { FlowSteps, STEP_TITLES, useStepAnnouncements } from './FlowSteps';
import { FooterScreen } from './FooterScreen';
import { GarmentStage } from './GarmentStage';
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
    Alert.alert('Discard this garment?', 'It has not been saved.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]);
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
    <>
      <Stack.Screen
        options={{
          title: STEP_TITLES[step],
          headerShown: step !== 'camera',
          headerLeft: () => (
            <Button label="Close" variant="quiet" onPress={leave} disabled={step === 'saving'} />
          ),
        }}
      />
      <CurrentStep state={state} flow={flow} onCloseCamera={closeCamera} />
    </>
  );
}

function CurrentStep({ state, flow, onCloseCamera }: { state: FlowState; flow: Flow; onCloseCamera: () => void }) {
  switch (state.step) {
    case 'category':
      return <CategoryGrid onChoose={(category: Category) => flow.chooseCategory(category)} />;
    case 'review':
    case 'saving':
      return <Review state={state} flow={flow} />;
    case 'done':
      return null;
    default:
      return <FlowSteps state={state} flow={flow} onCloseCamera={onCloseCamera} />;
  }
}

function Review({ state, flow }: { state: Extract<FlowState, { step: 'review' | 'saving' }>; flow: Flow }) {
  const { cutout, category, edits, analysis } = state;
  const saving = state.step === 'saving';
  return (
    <FooterScreen
      error={state.step === 'review' ? state.saveError : null}
      footer={
        <>
          <Button
            label="Save and add another"
            variant="secondary"
            onPress={() => flow.save(true)}
            disabled={saving}
            loading={state.step === 'saving' && state.another}
            style={styles.wide}
          />
          <Button
            label="Save"
            onPress={() => flow.save(false)}
            disabled={saving}
            loading={state.step === 'saving' && !state.another}
            style={styles.save}
          />
        </>
      }
    >
      <GarmentStage uri={cutout.files.cutoutUri} cutout={cutout.files} category={category}>
        <Button label="Retake" variant="quiet" onPress={flow.retake} disabled={saving} />
        {analysis.instances.length > 1 ? (
          <Button label="Change objects" variant="quiet" onPress={flow.reselect} disabled={saving} />
        ) : null}
      </GarmentStage>
      <GarmentForm
        value={draftDetails(category, cutout.colors, edits)}
        onChange={flow.edit}
        onResetColors={edits.colors ? flow.resetColors : undefined}
        disabled={saving}
      />
    </FooterScreen>
  );
}

const styles = StyleSheet.create({
  wide: { flex: 2 },
  save: { flex: 1 },
});
