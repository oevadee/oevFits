import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';

import { useSyncStatus } from '@/sync';
import { mustSignIn } from '@/sync/ui/words';
import { useTheme } from '@/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  const sync = useSyncStatus();
  if (mustSignIn(sync)) return <Redirect href="/welcome" />;
  return (
    // From iOS 26 the system draws the bar itself and ignores the two backgrounds.
    <NativeTabs tintColor={colors.accent} backgroundColor={colors.background} shadowColor={colors.line}>
      <NativeTabs.Trigger name="(today)">
        <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'sun.max', selected: 'sun.max.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="wardrobe">
        <NativeTabs.Trigger.Label>Wardrobe</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'tshirt', selected: 'tshirt.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="history">
        <NativeTabs.Trigger.Label>History</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'clock', selected: 'clock.fill' }} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
