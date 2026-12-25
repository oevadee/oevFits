import { TopBar } from 'oev-design-system/web';
import { type ReactNode, useEffect, useState } from 'react';

import type { Page } from './App';
import { useCloset } from './closet';
import { avatarUrl } from './cloud/images';
import { activityUnseen } from './cloud/social';
import { useProfile } from './profile';
import { usePath } from './router';
import { Icon } from './ui/icons';

/** The shared bar with the places of the phone's tabs, above every page. Admin shows only for admins. */
export function Shell({ page, admin, email, children }: { page: Page; admin: boolean; email: string; children: ReactNode }) {
  const { userId } = useCloset();
  const { me } = useProfile();
  const path = usePath();
  const [unseen, setUnseen] = useState(0);
  useEffect(() => {
    if (page === 'friends') return setUnseen(0);
    activityUnseen().then(setUnseen, () => setUnseen(0));
  }, [page]);

  return (
    <>
      <TopBar
        app="oevFits"
        logo={<Icon name="hanger" size={22} />}
        places={[
          { href: '/', label: 'Today' },
          { href: '/wardrobe', label: 'Wardrobe' },
          { href: '/friends', label: 'Friends', news: unseen > 0 ? 'New activity' : null },
          { href: '/history', label: 'History' },
          ...(admin ? [{ href: '/admin', label: 'Admin' }] : []),
        ]}
        path={path}
        person={{ id: userId, name: me?.name ?? (me?.username ? null : email), username: me?.username ?? null, pictureUrl: avatarUrl(me?.avatarPath ?? null) }}
        profileHref="/profile"
      />
      <main>{children}</main>
    </>
  );
}
