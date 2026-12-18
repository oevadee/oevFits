import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';

import { Button, Text } from '@/components';
import { LockButton } from '@/outfits/lock/LockButton';
import { minTouch, spacing, useTheme } from '@/theme';

import { displayName } from '../categories';
import { deleteGarment, updateGarment } from '../storage';
import type { Garment, Status } from '../types';
import { GarmentInfo } from './GarmentInfo';

/** Give it the garment's id as `key`, so a problem or a busy button never carries over. */
export function GarmentDetails({ garment }: { garment: Garment }) {
  const router = useRouter();
  const { colors } = useTheme();
  const [pending, setPending] = useState<Status | 'deleted' | null>(null);
  const [problem, setProblem] = useState<{ text: string; by: 'switch' | 'button' } | null>(null);
  const busy = pending !== null;
  const archived = garment.status === 'archived';
  // Shows the new position at once instead of snapping back while it saves.
  const inLaundry = (pending ?? garment.status) === 'laundry';

  const setStatus = async (status: Status, by: 'switch' | 'button') => {
    setPending(status);
    setProblem(null);
    try {
      if (!(await updateGarment(garment.id, { status }))) setProblem({ text: 'This garment no longer exists.', by });
    } catch (error) {
      console.error('Could not change the status', error);
      setProblem({ text: 'Your change was not saved. Try again.', by });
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
      setProblem({ text: 'This garment was not deleted. Try again.', by: 'button' });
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

  // Next to the control that failed, because the two are a screen apart.
  const problemAfter = (by: 'switch' | 'button') =>
    problem?.by === by ? (
      <Text color="danger" accessibilityRole="alert">
        {problem.text}
      </Text>
    ) : null;

  return (
    <>
      <View style={styles.head}>
        <Text variant="title">{displayName(garment)}</Text>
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
              onValueChange={(on) => void setStatus(on ? 'laundry' : 'available', 'switch')}
              trackColor={{ true: colors.accent, false: colors.line }}
              ios_backgroundColor={colors.line}
            />
          </View>
        )}
        {problemAfter('switch')}
      </View>
      <GarmentInfo garment={garment} />
      <View style={styles.actions}>
        {problemAfter('button')}
        {archived ? null : <LockButton garment={garment} />}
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
          onPress={() => void setStatus(archived ? 'available' : 'archived', 'button')}
        />
        <Button label="Delete" variant="danger" disabled={busy} onPress={confirmRemove} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  head: { gap: spacing.xs },
  actions: { gap: spacing.sm },
  laundry: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouch },
  label: { flex: 1 },
});
