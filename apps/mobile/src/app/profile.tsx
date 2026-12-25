import { ANY_STATUS } from '@oevfits/core/wardrobe/types';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';

import { Profile } from '@/components';
import { SYNC_ATTENTION } from '@/navigation/useProfileButton';
import { useWornCount } from '@/ratings/storage';
import { pickAndSetAvatar, removeAvatar, type AvatarResult } from '@/social/account/avatar';
import { useOwnProfile, usePerson } from '@/social/account/profile';
import { useFriends } from '@/social/friends/store';
import { PROBLEM_WORDS } from '@/social/problems';
import { OwnProfileForm } from '@/social/ui/OwnProfileForm';
import { useSyncStatus } from '@/sync';
import { needsOwner } from '@/sync/ui/words';
import { useGarmentCounts } from '@/wardrobe/storage';

/** Who the owner is, three numbers, and the way into Settings. */
export default function ProfileScreen() {
  const router = useRouter();
  const status = useSyncStatus();
  const person = usePerson();
  useOwnProfile(); // Asks the account again, as another app may have changed it.
  const wardrobe = useGarmentCounts({ statuses: ANY_STATUS });
  const worn = useWornCount();
  const { friends } = useFriends();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // State updates too late to stop a second tap in the same frame.
  const running = useRef(false);

  const run = async (task: () => Promise<AvatarResult>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setProblem(null);
    const result = await task().catch((error: unknown) => {
      console.warn('Profile picture', error);
      return 'unavailable' as const;
    });
    running.current = false;
    setBusy(false);
    if (result !== 'ok' && result !== 'cancelled') setProblem(PROBLEM_WORDS[result]);
  };

  return (
    <Profile
      person={person}
      stats={[
        { label: 'Pieces', value: wardrobe.loading ? null : wardrobe.total },
        { label: 'Fits worn', value: worn },
        { label: 'Friends', value: friends.filter(({ state }) => state === 'friend').length },
      ]}
      photo={{
        onPick: (from) => void run(() => pickAndSetAvatar(from)),
        onRemove: () => void run(removeAvatar),
        busy,
        problem,
      }}
      form={<OwnProfileForm />}
      signInNote="Sign in to pick a username and a picture that friends see."
      onSignIn={status.configured ? () => router.navigate('/sign-in') : undefined}
      onOpenSettings={() => router.push('/settings')}
      // eslint-disable-next-line react-hooks/purity -- The time only has to be right when something else changes.
      attention={needsOwner(status, Date.now()) ? SYNC_ATTENTION : null}
    />
  );
}
