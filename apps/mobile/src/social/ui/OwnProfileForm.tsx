import { useState } from 'react';

import { Button, ProfileForm, Text } from '@/components';
import { legacyName } from '@/profile/name';

import { refreshProfile, saveProfile, useOwnProfile } from '../account/profile';

/**
 * Name and username of the owner, filled in with what the account has. `onSaved` runs once both are saved. Never empty
 * because the account did not answer: saving that would rename somebody in every oev app.
 */
export function OwnProfileForm({ submitLabel, onSaved }: { submitLabel?: string; onSaved?: () => void }) {
  const profile = useOwnProfile();
  const [asking, setAsking] = useState(false);
  if (profile === undefined) {
    const retry = async () => {
      setAsking(true);
      await refreshProfile();
      setAsking(false);
    };
    return (
      <>
        <Text color="textMuted">Your profile loads when you are online.</Text>
        <Button label="Try again" accessibilityLabel="Load your profile again" variant="secondary" loading={asking} onPress={() => void retry()} />
      </>
    );
  }
  return (
    <ProfileForm
      name={profile.name ?? legacyName()}
      username={profile.username}
      submitLabel={submitLabel}
      onSave={async (typed) => {
        const result = await saveProfile(typed);
        if (result === 'ok') onSaved?.();
        return result;
      }}
    />
  );
}
