import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { minTouch, radius, useTheme } from '@/theme';

import { useUnseen } from '../activity/store';

/** The heart at the top of Friends, left of the profile button. A dot when something is new. */
export function ActivityButton() {
  const { colors } = useTheme();
  const router = useRouter();
  const unseen = useUnseen();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unseen > 0 ? `Activity, ${unseen} new` : 'Activity'}
      onPress={() => router.push('/activity')}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Image source="sf:heart" tintColor={colors.accentText} style={styles.icon} />
      {unseen > 0 ? <View testID="activity-dot" style={[styles.dot, { backgroundColor: colors.danger }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  dot: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: radius.full },
  icon: { width: 24, height: 22 },
});
