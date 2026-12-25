import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Text } from '@/components';
import { spacing, useTheme } from '@/theme';

/** Why the app picked this outfit, with a sparkle, so it reads as the app talking to you. */
export function WhyLine({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, style]}>
      <Image source="sf:sparkles" tintColor={colors.accentText} style={styles.icon} accessibilityElementsHidden />
      <Text style={styles.words}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  icon: { width: 18, height: 18, marginTop: 3 },
  words: { flex: 1 },
});
