import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { spacing, useTheme } from '@/theme';

export type ScreenProps = {
  children: ReactNode;
  scroll?: boolean;
  /** 16 pt around the content. Turn off for lists that run edge to edge. */
  padded?: boolean;
  /** Add 'top' on screens without a header. Ignored with `scroll`, where iOS insets the content. */
  edges?: readonly Edge[];
  /** Applied to the content, inside the scroll view when `scroll` is set. */
  style?: StyleProp<ViewStyle>;
};

const belowHeader: readonly Edge[] = ['left', 'right', 'bottom'];

export function Screen({
  children,
  scroll = false,
  padded = true,
  edges = belowHeader,
  style,
}: ScreenProps) {
  const { colors } = useTheme();
  const background = { backgroundColor: colors.background };

  if (!scroll) {
    return (
      <SafeAreaView edges={edges} style={[styles.fill, background]}>
        <View style={[styles.fill, padded && styles.padded, style]}>{children}</View>
      </SafeAreaView>
    );
  }
  return (
    <ScrollView
      style={[styles.fill, background]}
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.scrollContent, padded && styles.padded, style]}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  padded: { padding: spacing.md },
});
