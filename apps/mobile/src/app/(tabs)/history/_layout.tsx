import { TabStack } from 'oev-design-system/navigation';

import { useProfileButton } from '@/navigation/useProfileButton';

export default function HistoryLayout() {
  return <TabStack title="History" profile={useProfileButton()} />;
}
