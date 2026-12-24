import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Screen, Text } from '@/components';
import { minTouch, radius, spacing, useTheme } from '@/theme';

export type FooterAction = {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  loading?: boolean;
  hint?: string;
};

type Props = {
  children: ReactNode;
  /** Always in reach, so a garment can be saved without scrolling past the form. Primary one last. */
  actions: FooterAction[];
  error?: string | null;
};

/** Above this text size, two labels no longer fit next to each other. */
const STACK_ABOVE = 1.3;
/** The footer never scrolls, so unlimited text would leave no room for the form. */
const MAX_LABEL_SCALE = 1.5;

export function FooterScreen({ children, actions, error }: Props) {
  const { colors } = useTheme();
  const stacked = useWindowDimensions().fontScale > STACK_ABOVE;
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <Screen scroll style={styles.content}>
        {children}
      </Screen>
      <SafeAreaView edges={['bottom']} style={[styles.footer, { borderColor: colors.line }]}>
        {error ? (
          <Text color="danger" accessibilityRole="alert" maxFontSizeMultiplier={MAX_LABEL_SCALE}>
            {error}
          </Text>
        ) : null}
        <View testID="footer-actions" style={[styles.buttons, stacked ? styles.stacked : styles.row]}>
          {(stacked ? [...actions].reverse() : actions).map((action) => (
            <ActionButton key={action.label} {...action} style={stacked ? undefined : styles.inRow} />
          ))}
        </View>
      </SafeAreaView>
    </View>
  );
}

/** Looks like the shared Button, which cannot limit how far its label grows. */
function ActionButton({
  label, onPress, primary = false, disabled = false, loading = false, hint, style,
}: FooterAction & { style?: object }) {
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const color = primary ? 'onAccent' : 'text';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={() => {
        if (primary) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: primary ? colors.accent : colors.surface,
          borderColor: primary ? 'transparent' : colors.line,
          opacity: disabled && !loading ? 0.4 : pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <Text color={color} maxFontSizeMultiplier={MAX_LABEL_SCALE} style={[styles.label, loading && styles.hidden]}>
        {label}
      </Text>
      {loading ? <ActivityIndicator color={colors[color]} style={StyleSheet.absoluteFill} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { gap: spacing.lg },
  footer: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  buttons: { gap: spacing.sm, paddingBottom: spacing.sm },
  row: { flexDirection: 'row' },
  stacked: { flexDirection: 'column' },
  button: {
    minHeight: minTouch,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Each gets the room its label needs, plus an equal part of what is left.
  inRow: { flexGrow: 1, flexShrink: 1 },
  label: { fontWeight: '600', textAlign: 'center' },
  // Keeps its space, so the button does not change size while loading.
  hidden: { opacity: 0 },
});
