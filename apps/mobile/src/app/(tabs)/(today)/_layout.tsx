import { TabStack } from 'oev-design-system/navigation';

import { useProfileButton } from '@/navigation/useProfileButton';

export default function TodayLayout() {
  return <TabStack title="Today" profile={useProfileButton()} />;
}
