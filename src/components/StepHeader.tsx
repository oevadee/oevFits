import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { minTouch, spacing, useTheme } from '@/theme';

import { Text } from './Text';

/** The header stays on one line, so very large text would leave no room for the title. */
const MAX_SCALE = 1.5;

/**
 * Header for full-screen modals whose steps show and hide it. The native header cannot do that:
 * react-native-screens remounts a modal when its header appears or disappears, losing all state.
 */
export function StepHeader({ title, left }: { title: string; left: ReactNode }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: colors.background }}>
      <View style={styles.bar}>
        <View style={styles.side}>{left}</View>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_SCALE}
          style={styles.title}
        >
          {title}
        </Text>
        <View style={styles.side} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: minTouch, paddingHorizontal: spacing.xs },
  // Equal sides keep the title centred.
  side: { width: 96, alignItems: 'flex-start' },
  title: { flex: 1, textAlign: 'center', fontWeight: '600' },
});
