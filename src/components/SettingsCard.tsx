import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { radius, spacing, useTheme } from '@/theme';

import { Text } from './Text';

/** One group of settings: an icon in the theme colour, a title, and the controls on a card. */
export function SettingsCard({ title, icon, children }: { title: string; icon: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={styles.head}>
        <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
          <Image source={`sf:${icon}`} tintColor={colors.accentText} style={styles.icon} />
        </View>
        <Text variant="heading" style={styles.title}>
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 },
  badge: { width: 34, height: 34, borderRadius: radius.md - 2, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 19, height: 19 },
  title: { flex: 1, fontSize: 18, fontWeight: '700' },
});
