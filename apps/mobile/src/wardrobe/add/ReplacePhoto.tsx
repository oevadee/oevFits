import type { Category, GarmentColor } from '@oevfits/core/wardrobe/types';
import { usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, confirmDiscard, FooterScreen, StepHeader, Text } from '@/components';

import { replacePhoto } from '../storage';
import { FlowError } from './controller';
import { FlowSteps, STEP_TITLES, useStepAnnouncements } from './FlowSteps';
import { GarmentStage } from './GarmentStage';
import { LookPicker } from './LookPicker';
import { hasUnsavedWork } from './machine';
import { useFlow } from './useFlow';

type Props = {
  garmentId: string;
  category: Category;
  /** Starts from this photo instead of the camera: the stored original, to cut it out and light it again. */
  photoUri?: string;
  /** The edit form has changes too, so leaving the screen must ask even before a photo is taken. */
  formChanged: boolean;
  onCancel: () => void;
  onReplaced: (colors: GarmentColor[]) => void;
};

/** Takes the place of the edit form until a new photo is stored or the user cancels. */
export function ReplacePhoto({ garmentId, category, photoUri, formChanged, onCancel, onReplaced }: Props) {
  const { state, flow } = useFlow(category, async ({ photo }) => {
    if (!(await replacePhoto(garmentId, photo))) throw new FlowError('This garment no longer exists.');
  });
  const [leaving, setLeaving] = useState(false);
  const { step } = state;
  const saving = step === 'saving';
  const photoUnsaved = hasUnsavedWork(state);
  useStepAnnouncements(state);

  // Keeps the camera from opening for a moment before the stored photo is handed over.
  const [started, setStarted] = useState(photoUri === undefined);
  useEffect(() => {
    if (photoUri) flow.photoTaken(photoUri);
    setStarted(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Runs once, on opening.
  }, []);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Runs once, when the photo has been stored.
  }, [newColors]);

  const cancel = () => {
    if (photoUnsaved) confirmDiscard('Discard the new photo?', 'The current photo stays.', onCancel);
    else onCancel();
  };

  if (!started) return <View style={styles.fill} />;
  return (
    <View style={styles.fill}>
      {step === 'camera' ? null : (
        <StepHeader
          title={step === 'review' || saving ? 'New photo' : STEP_TITLES[step]}
          left={<Button label="Cancel" variant="quiet" onPress={cancel} disabled={saving} />}
        />
      )}
      {state.step === 'review' || state.step === 'saving' ? (
        <FooterScreen
          error={state.step === 'review' ? state.saveError : null}
          actions={[{ label: 'Use this photo', primary: true, onPress: () => flow.save(false), loading: saving, disabled: state.step === 'review' && state.pending !== null }]}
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
          <LookPicker state={state} flow={flow} />
          <Text color="textMuted">The current photo is replaced for good. Your details stay.</Text>
        </FooterScreen>
      ) : state.step === 'category' || state.step === 'done' ? null : (
        <FlowSteps
          state={state}
          flow={flow}
          onCloseCamera={state.step === 'camera' && state.back ? flow.closeCamera : onCancel}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
