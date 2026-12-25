import { useRouter } from 'expo-router';
import type { ProfileButtonProps } from 'oev-design-system/native';

import { usePerson } from '@/social/account/profile';
import { useSyncStatus } from '@/sync';
import { needsOwner } from '@/sync/ui/words';

export const SYNC_ATTENTION = 'cloud sync needs you';

/** What every tab gives `TabStack`: the owner's picture, with a dot when sync cannot go on without them. */
export function useProfileButton(): ProfileButtonProps {
  const router = useRouter();
  const person = usePerson();
  // eslint-disable-next-line react-hooks/purity -- The time only has to be right when something else changes.
  const attention = needsOwner(useSyncStatus(), Date.now()) ? SYNC_ATTENTION : null;
  return { person, attention, onPress: () => router.push('/profile') };
}
