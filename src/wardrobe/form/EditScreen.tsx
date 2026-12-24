import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button, confirmDiscard, EmptyState, Screen, StepHeader } from '@/components';
import { useTheme } from '@/theme';

import { FooterScreen } from '../add/FooterScreen';
import { GarmentStage } from '../add/GarmentStage';
import { ReplacePhoto } from '../add/ReplacePhoto';
import { resolveUri, updateGarment, useGarment } from '../storage';
import type { Garment } from '../types';
import { changedFields, editedDetails, withoutEdit, type Edits } from './details';
import { GarmentForm } from './GarmentForm';

export function EditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { garment, loading, error, retry } = useGarment(id);
  const { colors } = useTheme();
  const leave = useLeave();

  // A failed refresh does not matter while there is still a garment to edit.
  if (garment) return <Editor key={id} garment={garment} />;
  return (
    <View style={styles.fill}>
      <StepHeader
        title="Edit garment"
        left={<Button label="Close" variant="quiet" onPress={leave} />}
      />
      <Screen>
        {loading ? (
          <ActivityIndicator color={colors.accentText} accessibilityLabel="Loading" />
        ) : error ? (
          <EmptyState title="This garment could not be loaded" action={{ label: 'Try again', onPress: retry }} />
        ) : (
          <EmptyState
            title="This garment is gone"
            body="It was deleted from your wardrobe."
            action={{ label: 'Go back', onPress: leave }}
          />
        )}
      </Screen>
    </View>
  );
}

/** Holds the changes, so that they survive taking a new photo. */
function Editor({ garment }: { garment: Garment }) {
  const [edits, setEdits] = useState<Edits>({});
  const [replacing, setReplacing] = useState<'photo' | 'light' | null>(null);
  const changes = changedFields(garment, edits);

  if (replacing) {
    return (
      <ReplacePhoto
        garmentId={garment.id}
        category={edits.category ?? garment.category}
        photoUri={replacing === 'light' ? resolveUri(garment.photo.originalPath) : undefined}
        formChanged={Object.keys(changes).length > 0}
        onCancel={() => setReplacing(null)}
        onReplaced={(colors) => {
          setReplacing(null);
          // Offered as an unsaved change: the stored colours may have been corrected by hand.
          if (colors.length > 0) setEdits((current) => ({ colors, ...current }));
        }}
      />
    );
  }
  return (
    <Form
      garment={garment}
      edits={edits}
      changes={changes}
      setEdits={setEdits}
      onReplace={() => setReplacing('photo')}
      onImproveLight={() => setReplacing('light')}
    />
  );
}

type FormProps = {
  garment: Garment;
  edits: Edits;
  changes: Edits;
  setEdits: (update: (current: Edits) => Edits) => void;
  onReplace: () => void;
  onImproveLight: () => void;
};

function Form({ garment, edits, changes, setEdits, onReplace, onImproveLight }: FormProps) {
  const leave = useLeave();
  const [status, setStatus] = useState<'editing' | 'saving' | 'saved'>('editing');
  const [problem, setProblem] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);
  // State updates too late to stop a second tap in the same frame.
  const busy = useRef(false);
  const changed = Object.keys(changes).length > 0;
  const saving = status !== 'editing';

  const allowLeaving = usePreventRemove(changed && status !== 'saved' && !discarding, ({ repeat }) => {
    if (saving) return;
    confirmDiscard('Discard your changes?', 'They have not been saved.', () => {
      setDiscarding(true);
      repeat();
    }, 'Keep editing');
  });

  useEffect(() => {
    if (status !== 'saved') return;
    allowLeaving();
    leave();
    // Runs once, after saving.
  }, [status]);

  const save = async () => {
    if (busy.current) return;
    busy.current = true;
    setStatus('saving');
    setProblem(null);
    try {
      if (await updateGarment(garment.id, changes)) {
        setStatus('saved');
        return;
      }
      setProblem('This garment no longer exists.');
    } catch {
      setProblem('Your changes were not saved. Try again.');
    }
    busy.current = false;
    setStatus('editing');
  };

  return (
    <View style={styles.fill}>
      <StepHeader
        title="Edit garment"
        left={<Button label="Cancel" variant="quiet" onPress={leave} disabled={saving} />}
      />
      <FooterScreen
        error={problem}
        actions={[
          {
            label: 'Save',
            primary: true,
            onPress: () => void save(),
            disabled: !changed && !saving,
            loading: saving,
            hint: changed ? undefined : 'Nothing has changed yet',
          },
        ]}
      >
        <GarmentStage
          uri={resolveUri(garment.photo.cutoutPath)}
          cutout={garment.photo}
          category={edits.category ?? garment.category}
        >
          <Button label="Replace photo" variant="quiet" onPress={onReplace} disabled={saving} />
          <Button label="Improve light" variant="quiet" onPress={onImproveLight} disabled={saving} />
        </GarmentStage>
        <GarmentForm
          value={editedDetails(garment, edits)}
          onChange={(change) => setEdits((current) => ({ ...current, ...change }))}
          onResetColors={
            changes.colors ? () => setEdits((current) => withoutEdit(current, 'colors')) : undefined
          }
          disabled={saving}
        />
      </FooterScreen>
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

const styles = StyleSheet.create({ fill: { flex: 1 } });
