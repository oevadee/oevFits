import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';

import { Image } from 'expo-image';

import { Button, IconButton, Text } from '@/components';
import { LockButton, useLockToggle } from '@/outfits/lock/LockButton';
import { OCCASION_LABELS, useOccasionsEnabled } from '@/profile/occasions';
import { minTouch, radius, spacing, useTheme } from '@/theme';

import { CATEGORY_INFO, displayName } from '../categories';
import { SEASON_LABELS } from '../form/labels';
import { deleteGarment, updateGarment } from '../storage';
import type { Garment, Status } from '../types';
import { GarmentInfo } from './GarmentInfo';
import { GarmentStats } from './GarmentStats';

/** Where a problem shows. */
type Control = 'switch' | 'button' | 'delete';

/** Give it the garment's id as `key`, so a problem or a busy button never carries over. */
export function GarmentDetails({ garment }: { garment: Garment }) {
  const router = useRouter();
  const { colors } = useTheme();
  const [pending, setPending] = useState<Status | 'deleted' | null>(null);
  const [problem, setProblem] = useState<{ text: string; by: Control } | null>(null);
  const busy = pending !== null;
  const archived = garment.status === 'archived';
  // Shows the new position at once instead of snapping back while it saves.
  const inLaundry = (pending ?? garment.status) === 'laundry';

  const setStatus = async (status: Status, by: Control) => {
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
      setProblem({ text: 'This garment was not deleted. Try again.', by: 'delete' });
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

  // Next to the control that failed, because they are a screen apart.
  const problemAfter = (by: Control) =>
    problem?.by === by ? (
      <Text color="danger" accessibilityRole="alert">
        {problem.text}
      </Text>
    ) : null;

  return (
    <>
      <View style={styles.head}>
        <Text variant="title" style={styles.centered}>
          {displayName(garment)}
        </Text>
        <Text color="textMuted" style={styles.centered}>
          {archived ? 'Archived. It stays out of your wardrobe until you restore it.' : CATEGORY_INFO[garment.category].label}
        </Text>
      </View>
      <Tags garment={garment} />
      <GarmentStats garmentId={garment.id} />
      {archived ? null : (
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
            <Image source="sf:washer" tintColor={colors.accentText} style={styles.badgeIcon} />
          </View>
          <View style={styles.grow}>
            <Text style={styles.label}>In laundry</Text>
            <Text variant="caption" color="textMuted">
              Left out of outfits until it is back
            </Text>
          </View>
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
      <Actions
        garment={garment}
        archived={archived}
        busy={busy}
        onEdit={() => router.navigate({ pathname: '/edit/[id]', params: { id: garment.id } })}
        onArchive={() => void setStatus(archived ? 'available' : 'archived', 'button')}
      />
      {problemAfter('button')}
      <View style={[styles.details, { backgroundColor: colors.surface }]}>
        <GarmentInfo garment={garment} />
      </View>
      <Button label="Delete garment" variant="danger" disabled={busy} loading={pending === 'deleted'} onPress={confirmRemove} />
      {problemAfter('delete')}
    </>
  );
}

/** Seasons in the theme colour, occasions as outlines. */
function Tags({ garment }: { garment: Garment }) {
  const { colors } = useTheme();
  const occasionsOn = useOccasionsEnabled();
  const seasons = garment.seasons.map((season) => SEASON_LABELS[season]);
  const occasions = occasionsOn ? garment.occasions.map((occasion) => OCCASION_LABELS[occasion]) : [];
  if (seasons.length + occasions.length === 0) return null;
  return (
    <View style={styles.tags} accessible accessibilityLabel={[...seasons, ...occasions].join(', ')}>
      {seasons.map((label) => (
        <Text key={label} variant="caption" color="accent" style={[styles.tag, { backgroundColor: colors.accentSoft }]}>
          {label}
        </Text>
      ))}
      {occasions.map((label) => (
        <Text key={label} variant="caption" style={[styles.tag, styles.outline, { borderColor: colors.line, backgroundColor: colors.surface }]}>
          {label}
        </Text>
      ))}
    </View>
  );
}

/** Lock in, Edit and Archive as one row of round buttons, with what locking did below. */
function Actions({ garment, archived, busy, onEdit, onArchive }: {
  garment: Garment;
  archived: boolean;
  busy: boolean;
  onEdit: () => void;
  onArchive: () => void;
}) {
  const lock = useLockToggle(garment);
  return (
    <View style={styles.actionsBox}>
      <View style={styles.actions}>
        {archived ? null : <LockButton locked={lock.locked} onPress={lock.toggle} />}
        <IconButton icon="pencil" label="Edit" showLabel disabled={busy} onPress={onEdit} />
        <IconButton
          icon={archived ? 'arrow.uturn.backward' : 'archivebox'}
          label={archived ? 'Restore' : 'Archive'}
          showLabel
          disabled={busy}
          onPress={onArchive}
        />
      </View>
      {!archived && lock.note ? (
        <Text variant="caption" color="textMuted">
          {lock.note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: spacing.xs },
  centered: { textAlign: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  tag: { fontWeight: '700', paddingHorizontal: spacing.sm + 4, paddingVertical: 5, borderRadius: radius.full, overflow: 'hidden' },
  outline: { borderWidth: StyleSheet.hairlineWidth, fontWeight: '600' },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, minHeight: minTouch,
    padding: spacing.md, borderRadius: radius.lg,
    borderCurve: 'continuous',
  },
  badge: { width: 34, height: 34, borderRadius: radius.md - 2, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  badgeIcon: { width: 19, height: 19 },
  grow: { flex: 1 },
  label: { fontWeight: '700' },
  actionsBox: { gap: spacing.sm },
  actions: { flexDirection: 'row', justifyContent: 'space-around' },
  details: { padding: spacing.md, borderRadius: radius.lg, borderCurve: 'continuous' },
});
