import { Stack, usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { Button, Text } from '@/components';

import { replacePhoto } from '../storage';
import type { Category, GarmentColor } from '../types';
import { FlowError } from './controller';
import { FlowSteps, STEP_TITLES, useStepAnnouncements } from './FlowSteps';
import { FooterScreen } from './FooterScreen';
import { GarmentStage } from './GarmentStage';
import { hasUnsavedWork } from './machine';
import { useFlow } from './useFlow';

type Props = {
  garmentId: string;
  category: Category;
  /** The edit form has changes too, so leaving the screen must ask even before a photo is taken. */
  formChanged: boolean;
  onCancel: () => void;
  onReplaced: (colors: GarmentColor[]) => void;
};

/** Takes the place of the edit form until a new photo is stored or the user cancels. */
export function ReplacePhoto({ garmentId, category, formChanged, onCancel, onReplaced }: Props) {
  const { state, flow } = useFlow(category, async ({ photo }) => {
    if (!(await replacePhoto(garmentId, photo))) throw new FlowError('This garment no longer exists.');
  });
  const [leaving, setLeaving] = useState(false);
  const { step } = state;
  const saving = step === 'saving';
  const photoUnsaved = hasUnsavedWork(state);
  useStepAnnouncements(state);

  usePreventRemove((photoUnsaved || formChanged) && !leaving, ({ repeat }) => {
    if (saving) return;
    confirmDiscard('Discard your changes?', 'They have not been saved.', () => {
      setLeaving(true);
      repeat();
    });
  });

  const newColors = state.step === 'done' ? state.cutout.colors : null;
  useEffect(() => {
    if (newColors) onReplaced(newColors);
    // Runs once, when the photo has been stored.
  }, [newColors]);

  const cancel = () => {
    if (photoUnsaved) confirmDiscard('Discard the new photo?', 'The current photo stays.', onCancel);
    else onCancel();
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: step === 'review' || saving ? 'New photo' : STEP_TITLES[step],
          headerShown: step !== 'camera',
          headerLeft: () => <Button label="Cancel" variant="quiet" onPress={cancel} disabled={saving} />,
        }}
      />
      {state.step === 'review' || state.step === 'saving' ? (
        <FooterScreen
          error={state.step === 'review' ? state.saveError : null}
          footer={
            <Button label="Use this photo" onPress={() => flow.save(false)} loading={saving} style={styles.use} />
          }
        >
          <GarmentStage
            uri={state.cutout.files.cutoutUri}
            cutout={state.cutout.files}
            category={state.category}
          >
            <Button label="Retake" variant="quiet" onPress={flow.retake} disabled={saving} />
            {state.analysis.instances.length > 1 ? (
              <Button label="Change objects" variant="quiet" onPress={flow.reselect} disabled={saving} />
            ) : null}
          </GarmentStage>
          <Text color="textMuted">The current photo is replaced for good. Your details stay.</Text>
        </FooterScreen>
      ) : state.step === 'category' || state.step === 'done' ? null : (
        <FlowSteps
          state={state}
          flow={flow}
          onCloseCamera={state.step === 'camera' && state.back ? flow.closeCamera : onCancel}
        />
      )}
    </>
  );
}

function confirmDiscard(title: string, message: string, onDiscard: () => void) {
  Alert.alert(title, message, [
    { text: 'Keep it', style: 'cancel' },
    { text: 'Discard', style: 'destructive', onPress: onDiscard },
  ]);
}

const styles = StyleSheet.create({ use: { flex: 1 } });
