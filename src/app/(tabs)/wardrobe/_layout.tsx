import { TabStack } from 'oev-design-system/navigation';

import { useProfileButton } from '@/navigation/useProfileButton';

export default function WardrobeLayout() {
  return <TabStack title="Wardrobe" profile={useProfileButton()} />;
}
