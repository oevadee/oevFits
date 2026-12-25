import { LOOK_OPTIONS } from '@oevfits/core/wardrobe/photo/looks';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Segmented, Text } from '@/components';
import { spacing, useTheme } from '@/theme';

import type { Flow } from './controller';
import type { FlowState } from './machine';

type Props = { state: Extract<FlowState, { step: 'review' | 'saving' }>; flow: Flow };

/** Switches between the photo as it was taken and even light, to compare them on the garment itself. */
export function LookPicker({ state, flow }: Props) {
  const { colors } = useTheme();
  const pending = state.step === 'review' ? state.pending : null;
  return (
    <View style={styles.container}>
      <Segmented
        label="Light"
        options={LOOK_OPTIONS}
        value={pending ?? state.cutout.look}
        onChange={flow.chooseLook}
        disabled={state.step === 'saving'}
      />
      <View style={styles.hint}>
        {pending ? <ActivityIndicator size="small" color={colors.accentText} accessibilityLabel="Changing the light" /> : null}
        <Text variant="caption" color="textMuted" style={styles.text}>
          Evens out shadows. Prints and wear stay as they are. Pick a softer light if a fade in the fabric gets lost.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  hint: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  text: { flex: 1 },
});
