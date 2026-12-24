import { TabStack } from 'oev-design-system/navigation';

import { useProfileButton } from '@/navigation/useProfileButton';
import { ActivityButton } from '@/social/ui/ActivityButton';

export default function FriendsLayout() {
  return <TabStack title="Friends" profile={useProfileButton()} action={<ActivityButton />} />;
}
