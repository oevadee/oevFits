import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Asks once. After a "no", iOS answers by itself, without showing anything. */
export async function askPermission(): Promise<boolean> {
  const { granted } = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true },
  });
  return granted;
}

/** Null until it is known. Follows what the owner changes in iPhone Settings. */
export function usePermission(): [boolean | null, (granted: boolean) => void] {
  const [granted, setGranted] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    const check = () =>
      Notifications.getPermissionsAsync().then(
        (permission) => active && setGranted(permission.granted),
        (error: unknown) => console.warn('Could not check the permission for reminders', error),
      );
    void check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return [granted, setGranted];
}
