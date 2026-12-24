import { ProfileForm } from '@/components';
import { legacyName } from '@/profile/name';

import { saveProfile, useOwnProfile } from '../account/profile';

/** Name and username of the owner, filled in with what the account has. `onSaved` runs once both are saved. */
export function OwnProfileForm({ submitLabel, onSaved }: { submitLabel?: string; onSaved?: () => void }) {
  const profile = useOwnProfile();
  return (
    <ProfileForm
      name={profile?.name ?? legacyName()}
      username={profile?.username}
      submitLabel={submitLabel}
      onSave={async (typed) => {
        const result = await saveProfile(typed);
        if (result === 'ok') onSaved?.();
        return result;
      }}
    />
  );
}
