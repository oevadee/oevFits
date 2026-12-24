import { Button, Profile, ProfileForm } from 'oev-design-system/web';

import { useProfile } from './profile';
import { signOut } from './session';

/** Shown once, to somebody who has no username in any oev app yet: friends find each other by it. */
export function ChooseUsername({ userId }: { userId: string }) {
  const { me, save } = useProfile();
  return (
    <div className="center">
      <div className="narrow form">
        <h1>Welcome to oevFits</h1>
        <Profile person={{ id: userId, name: me?.name ?? null, username: null }} form={<ProfileForm name={me?.name} onSave={save} />} />
        <Button variant="quiet" label="Sign out" onPress={signOut} />
      </div>
    </div>
  );
}
