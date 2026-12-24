import { Button, Profile, ProfileForm } from 'oev-design-system/web';

import { useProfile } from './profile';
import { signOut } from './session';

/** Shown once. What was chosen in another oev app is filled in, and saving it lets friends in oevFits find this person. */
export function ChooseUsername({ userId }: { userId: string }) {
  const { me, save } = useProfile();
  return (
    <div className="center">
      <div className="narrow form">
        <h1>Welcome to oevFits</h1>
        <Profile person={{ id: userId, name: me?.name ?? null, username: null }} form={<ProfileForm name={me?.name} username={me?.username} onSave={save} />} />
        <Button variant="quiet" label="Sign out" onPress={signOut} />
      </div>
    </div>
  );
}
