import { ConfirmDialog, Profile } from 'oev-design-system/web';
import { useEffect, useState } from 'react';

import { useCloset } from '../closet';
import { type AvatarResult, type Me, removeAvatar, setAvatar } from '../cloud/account';
import { avatarUrl } from '../cloud/images';
import { fetchFriends } from '../cloud/social';
import { useProfile } from '../profile';

const PICTURE_PROBLEMS: Record<Exclude<AvatarResult, 'ok'>, string> = {
  unreadable: 'That photo could not be opened. Try a JPEG or PNG; HEIC photos open in Safari only.',
  failed: 'That picture was not saved. Check your connection and try again.',
};

/** The shared profile, with what oevFits counts. */
export function PersonCard({ me }: { me: Me }) {
  const { closet, userId } = useCloset();
  const { reload } = useProfile();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [isAsking, setAsking] = useState(false);
  const [friends, setFriends] = useState<number | null>(null);
  useEffect(() => {
    fetchFriends().then((list) => setFriends(list.filter(({ state }) => state === 'friend').length), () => {});
  }, []);

  const run = async (task: () => Promise<AvatarResult>) => {
    setBusy(true);
    setProblem(null);
    const result = await task();
    if (result === 'ok') await reload();
    else setProblem(PICTURE_PROBLEMS[result]);
    setBusy(false);
  };

  return (
    <>
      <Profile
        person={{ id: userId, name: me.name, username: me.username, pictureUrl: avatarUrl(me.avatarPath) }}
        stats={[
          { label: 'Pieces', value: closet?.garments.size ?? null },
          { label: 'Fits worn', value: closet?.wears.size ?? null },
          { label: 'Friends', value: friends },
        ]}
        photo={{ onPick: (file) => void run(() => setAvatar(userId, file)), onRemove: () => setAsking(true), busy, problem }}
      />
      <ConfirmDialog
        open={isAsking}
        title="Remove your photo?"
        message="Every oev app shows the first letter of your name instead."
        confirmLabel="Remove photo"
        destructive
        onConfirm={() => { setAsking(false); void run(removeAvatar); }}
        onCancel={() => setAsking(false)}
      />
    </>
  );
}
