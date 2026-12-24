import { Stack, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useHeaderOptions } from 'oev-design-system/navigation';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useDisplayName } from '@/profile/name';
import { useMyAccount } from '@/social/friends/store';
import { Avatar } from '@/social/ui/Avatar';
import { useSyncStatus } from '@/sync';
import { needsOwner, needsSignIn } from '@/sync/ui/words';
import { minTouch, radius, useTheme } from '@/theme';

/** Native tabs have no header of their own, so each tab is a small stack with one screen. */
export function TabStack({ title, extra }: { title: string; extra?: () => ReactNode }) {
  return (
    <Stack screenOptions={useHeaderOptions()}>
      <Stack.Screen
        name="index"
        options={{
          title,
          headerRight: () =>
            extra ? (
              <View style={styles.buttons}>
                {extra()}
                <ProfileButton />
              </View>
            ) : (
              <ProfileButton />
            ),
        }}
      />
    </Stack>
  );
}

/** Opens the profile, where Settings lives. Shows the owner's picture once there is an account. */
function ProfileButton() {
  const { colors } = useTheme();
  const router = useRouter();
  const status = useSyncStatus();
  const signedIn = status.configured && !needsSignIn(status);
  const account = useMyAccount();
  const displayName = useDisplayName();
  const attention = needsOwner(status, Date.now());
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={attention ? 'Profile, cloud sync needs you' : 'Profile'}
      accessibilityState={{ disabled: false }}
      onPress={() => router.push('/profile')}
      style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
    >
      {signedIn && account ? (
        <Avatar person={{ ...account, displayName: displayName || account.displayName }} size={28} />
      ) : (
        <Image source="sf:person.crop.circle" tintColor={colors.text} style={styles.icon} />
      )}
      {attention ? <View style={[styles.dot, { backgroundColor: colors.danger }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', alignItems: 'center' },
  headerButton: {
    width: minTouch,
    height: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  dot: { position: 'absolute', top: 6, right: 6, width: 8, height: 8, borderRadius: radius.full },
  icon: { width: 24, height: 24 },
});
