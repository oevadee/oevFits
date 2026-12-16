import { Stack, useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet } from 'react-native';

import { Button, EmptyState, Screen } from '@/components';
import { useTheme } from '@/theme';

import { FooterScreen } from '../add/FooterScreen';
import { GarmentStage } from '../add/GarmentStage';
import { ReplacePhoto } from '../add/ReplacePhoto';
import { resolveUri, updateGarment, useGarment } from '../storage';
import type { Garment } from '../types';
import { changedFields, withoutEdit, type Edits } from './details';
import { GarmentForm } from './GarmentForm';

export function EditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { garment, loading, error } = useGarment(id);
  const { colors } = useTheme();
  const leave = useLeave();

  // A failed refresh does not matter while there is still a garment to edit.
  if (garment) return <Editor key={id} garment={garment} />;
  return (
    <>
      <Stack.Screen
        options={{
          title: 'Edit garment',
          headerShown: true,
          headerLeft: () => <Button label="Close" variant="quiet" onPress={leave} />,
        }}
      />
      <Screen>
        {loading ? (
          <ActivityIndicator color={colors.accent} accessibilityLabel="Loading" />
        ) : (
          <EmptyState
            title={error ? 'This garment could not be loaded' : 'This garment is gone'}
            body={error ? 'Go back and open it again.' : 'It was deleted from your wardrobe.'}
            action={{ label: 'Go back', onPress: leave }}
          />
        )}
      </Screen>
    </>
  );
}

/** Holds the changes, so that they survive taking a new photo. */
function Editor({ garment }: { garment: Garment }) {
  const [edits, setEdits] = useState<Edits>({});
  const [replacing, setReplacing] = useState(false);
  const changes = changedFields(garment, edits);

  if (replacing) {
    return (
      <ReplacePhoto
        garmentId={garment.id}
        category={edits.category ?? garment.category}
        formChanged={Object.keys(changes).length > 0}
        onCancel={() => setReplacing(false)}
        onReplaced={(colors) => {
          setReplacing(false);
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
      onReplace={() => setReplacing(true)}
    />
  );
}

type FormProps = {
  garment: Garment;
  edits: Edits;
  changes: Edits;
  setEdits: (update: (current: Edits) => Edits) => void;
  onReplace: () => void;
};

function Form({ garment, edits, changes, setEdits, onReplace }: FormProps) {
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
    Alert.alert('Discard your changes?', 'They have not been saved.', [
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
    <>
      <Stack.Screen
        options={{
          title: 'Edit garment',
          headerShown: true,
          headerLeft: () => <Button label="Cancel" variant="quiet" onPress={leave} disabled={saving} />,
        }}
      />
      <FooterScreen
        error={problem}
        footer={
          <Button
            label="Save changes"
            onPress={() => void save()}
            disabled={!changed && !saving}
            loading={saving}
            accessibilityHint={changed ? undefined : 'Nothing has changed yet'}
            style={styles.save}
          />
        }
      >
        <GarmentStage
          uri={resolveUri(garment.photo.cutoutPath)}
          cutout={garment.photo}
          category={edits.category ?? garment.category}
        >
          <Button label="Replace photo" variant="quiet" onPress={onReplace} disabled={saving} />
        </GarmentStage>
        <GarmentForm
          value={{ ...garment, ...edits }}
          onChange={(change) => setEdits((current) => ({ ...current, ...change }))}
          onResetColors={
            changes.colors ? () => setEdits((current) => withoutEdit(current, 'colors')) : undefined
          }
          disabled={saving}
        />
      </FooterScreen>
    </>
  );
}

function useLeave() {
  const router = useRouter();
  return () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
}

const styles = StyleSheet.create({ save: { flex: 1 } });
