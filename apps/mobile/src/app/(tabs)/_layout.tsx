import { ANY_STATUS } from '@oevfits/core/wardrobe/types';
import { Redirect } from 'expo-router';
import { AppTabs } from 'oev-design-system/navigation';

import { useChosenCategories } from '@/profile/categories';
import { useUnseen, useUnseenUpdates } from '@/social/activity/store';
import { needsOnboarding } from '@/profile/onboarding';
import { useSyncStatus } from '@/sync';
import { mustSignIn } from '@/sync/ui/words';
import { useGarmentCounts } from '@/wardrobe/storage';

export default function TabsLayout() {
  const sync = useSyncStatus();
  const chosen = useChosenCategories();
  const wardrobe = useGarmentCounts({ statuses: ANY_STATUS });
  useUnseenUpdates();
  const unseen = useUnseen();
  if (mustSignIn(sync)) return <Redirect href="/welcome" />;
  const garments = wardrobe.loading || wardrobe.error ? null : wardrobe.total;
  if (needsOnboarding({ sync, chosen, garments })) return <Redirect href="/onboarding" />;
  return (
    <AppTabs
      tabs={[
        { name: '(today)', label: 'Today', icon: 'sun.max', selectedIcon: 'sun.max.fill' },
        { name: 'wardrobe', label: 'Wardrobe', icon: 'tshirt', selectedIcon: 'tshirt.fill' },
        { name: 'friends', label: 'Friends', icon: 'person.2', selectedIcon: 'person.2.fill', hasNews: unseen > 0 },
        { name: 'history', label: 'History', icon: 'clock', selectedIcon: 'clock.fill' },
      ]}
    />
  );
}
