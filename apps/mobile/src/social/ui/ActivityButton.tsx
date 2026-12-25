import { useRouter } from 'expo-router';

import { HeaderButton } from '@/components';

import { useUnseen } from '../activity/store';

/** The heart at the top of Friends, left of the profile button. A dot when something is new. */
export function ActivityButton() {
  const router = useRouter();
  const unseen = useUnseen();
  return (
    <HeaderButton
      icon="heart"
      label={unseen > 0 ? `Activity, ${unseen} new` : 'Activity'}
      hasNews={unseen > 0}
      onPress={() => router.push('/activity')}
    />
  );
}
