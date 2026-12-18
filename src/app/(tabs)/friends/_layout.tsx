import { TabStack } from '@/navigation/TabStack';
import { ActivityButton } from '@/social/ui/ActivityButton';

export default function FriendsLayout() {
  return <TabStack title="Friends" extra={() => <ActivityButton />} />;
}
