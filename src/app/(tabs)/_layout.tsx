import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';

import { useChosenCategories } from '@/profile/categories';
import { useUnseen, useUnseenUpdates } from '@/social/activity/store';
import { needsOnboarding } from '@/profile/onboarding';
import { useSyncStatus } from '@/sync';
import { mustSignIn } from '@/sync/ui/words';
import { useTheme } from '@/theme';
import { useGarments } from '@/wardrobe/storage';
import { STATUSES } from '@/wardrobe/types';

const ANY_STATUS = [...STATUSES];

export default function TabsLayout() {
  const { colors } = useTheme();
  const sync = useSyncStatus();
  const chosen = useChosenCategories();
  const wardrobe = useGarments({ statuses: ANY_STATUS });
  useUnseenUpdates();
  const unseen = useUnseen();
  if (mustSignIn(sync)) return <Redirect href="/welcome" />;
  const garments = wardrobe.loading || wardrobe.error ? null : wardrobe.garments.length;
  if (needsOnboarding({ sync, chosen, garments })) return <Redirect href="/onboarding" />;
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
      <NativeTabs.Trigger name="friends">
        <NativeTabs.Trigger.Label>Friends</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.2', selected: 'person.2.fill' }} />
        {/* A plain dot when something is new, nothing otherwise. A Badge with text ignores `hidden`, so it is left out. */}
        {unseen > 0 ? <NativeTabs.Trigger.Badge /> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="history">
        <NativeTabs.Trigger.Label>History</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'clock', selected: 'clock.fill' }} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
