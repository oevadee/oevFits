import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';

import { Button, Text } from '@/components';
import { minTouch, spacing, useTheme } from '@/theme';

import { displayName } from '../categories';
import { deleteGarment, updateGarment } from '../storage';
import type { Garment, Status } from '../types';

/** Give it the garment's id as `key`, so a problem or a busy button never carries over. */
export function GarmentActions({ garment }: { garment: Garment }) {
  const router = useRouter();
  const { colors } = useTheme();
  const [pending, setPending] = useState<Status | 'deleted' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = pending !== null;
  const archived = garment.status === 'archived';
  // Shows the new position at once instead of snapping back while it saves.
  const inLaundry = (pending ?? garment.status) === 'laundry';

  const setStatus = async (status: Status) => {
    setPending(status);
    setProblem(null);
    try {
      if (!(await updateGarment(garment.id, { status }))) setProblem('This garment no longer exists.');
    } catch (error) {
      console.error('Could not change the status', error);
      setProblem('Your change was not saved. Try again.');
    } finally {
      setPending(null);
    }
  };

  const remove = async () => {
    setPending('deleted');
    setProblem(null);
    try {
      await deleteGarment(garment.id);
    } catch (error) {
      console.error('Could not delete the garment', error);
      setProblem('This garment was not deleted. Try again.');
    } finally {
      setPending(null);
    }
  };

  const confirmRemove = () =>
    Alert.alert(
      `Delete ${displayName(garment)}?`,
      'Its photos and details are removed for good. Archive it instead to keep them.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void remove() },
      ],
    );

  return (
    <View style={styles.actions}>
      {archived ? (
        <Text color="textMuted">Archived. It stays out of your wardrobe until you restore it.</Text>
      ) : (
        <View style={styles.laundry}>
          <Text style={styles.label}>In laundry</Text>
          <Switch
            accessibilityRole="switch"
            accessibilityLabel="In laundry"
            accessibilityState={{ checked: inLaundry, disabled: busy }}
            value={inLaundry}
            disabled={busy}
            onValueChange={(on) => void setStatus(on ? 'laundry' : 'available')}
            trackColor={{ true: colors.accent, false: colors.line }}
            ios_backgroundColor={colors.line}
          />
        </View>
      )}
      {problem ? (
        <Text color="danger" accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
      <Button
        label="Edit"
        variant="secondary"
        disabled={busy}
        onPress={() => router.navigate({ pathname: '/edit/[id]', params: { id: garment.id } })}
      />
      <Button
        label={archived ? 'Restore' : 'Archive'}
        variant="secondary"
        disabled={busy}
        onPress={() => void setStatus(archived ? 'available' : 'archived')}
      />
      <Button label="Delete" variant="danger" disabled={busy} onPress={confirmRemove} />
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { gap: spacing.sm },
  laundry: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouch },
  label: { flex: 1 },
});
