import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Screen, Text } from '@/components';
import { spacing, useTheme } from '@/theme';

type Props = {
  children: ReactNode;
  /** Always in reach, so a garment can be saved without scrolling past the form. */
  footer: ReactNode;
  error?: string | null;
};

export function FooterScreen({ children, footer, error }: Props) {
  const { colors } = useTheme();
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <Screen scroll style={styles.content}>
        {children}
      </Screen>
      <SafeAreaView edges={['bottom']} style={[styles.footer, { borderColor: colors.line }]}>
        {error ? (
          <Text color="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <View style={styles.buttons}>{footer}</View>
      </SafeAreaView>
    </View>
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
  buttons: { flexDirection: 'row', gap: spacing.sm, paddingBottom: spacing.sm },
});
