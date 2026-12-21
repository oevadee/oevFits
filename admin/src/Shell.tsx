import { type ReactNode, useEffect, useState } from 'react';

import type { Page } from './App';
import { useCloset } from './closet';
import { activityUnseen } from './cloud/social';
import { useProfile } from './profile';
import { Link } from './router';
import { signOut } from './session';
import { Avatar } from './ui/Avatar';
import { Icon, type IconName } from './ui/icons';

const NAV: { page: Page; href: string; label: string; icon: IconName }[] = [
  { page: 'today', href: '/', label: 'Today', icon: 'today' },
  { page: 'wardrobe', href: '/wardrobe', label: 'Wardrobe', icon: 'wardrobe' },
  { page: 'friends', href: '/friends', label: 'Friends', icon: 'friends' },
  { page: 'history', href: '/history', label: 'History', icon: 'history' },
];

/** The sidebar in place of the phone's tab bar. Admin shows only for admins. */
export function Shell({ page, admin, email, children }: { page: Page; admin: boolean; email: string; children: ReactNode }) {
  const { userId } = useCloset();
  const { account, profile } = useProfile();
  const displayName = (profile ? profile.display_name : account?.displayName) ?? '';
  const name = displayName || (account ? `@${account.username}` : email);
  const [unseen, setUnseen] = useState(0);
  useEffect(() => {
    if (page === 'friends') return setUnseen(0);
    activityUnseen().then(setUnseen, () => setUnseen(0));
  }, [page]);

  return (
    <div className="layout">
      <nav className="sidebar" aria-label="Main">
        <div className="brand">
          <span className="brand-mark"><Icon name="hanger" size={22} /></span>
          oevFits
        </div>
        {NAV.map((item) => (
          <Link key={item.page} href={item.href} className={item.page === page ? 'nav active' : 'nav'} aria-current={item.page === page ? 'page' : undefined}>
            <Icon name={item.icon} />
            {item.label}
            {item.page === 'friends' && unseen > 0 && <span className="dot" aria-label="New activity" />}
          </Link>
        ))}
        {admin && (
          <>
            <div className="nav-section">Only you</div>
            <Link href="/admin" className={page === 'admin' ? 'nav active' : 'nav'} aria-current={page === 'admin' ? 'page' : undefined}>
              <Icon name="admin" />Admin
            </Link>
          </>
        )}
        <div className="grow" />
        <p className="sidebar-note small muted"><Icon name="phone" size={16} />Rate outfits and share fit checks in the iPhone app. Everything syncs both ways.</p>
        <div className="me">
          <Link href="/profile" className="me-link" aria-label="Profile and settings" aria-current={page === 'profile' ? 'page' : undefined}>
            <Avatar person={{ userId, username: account?.username ?? email, displayName, avatarPath: account?.avatarPath ?? null }} />
          </Link>
          <div className="me-text">
            <Link href="/profile" className="me-name">{name}</Link>
            <span className="small me-links"><Link href="/profile" className="link">Settings</Link>
            <button className="link" onClick={signOut}>Sign out</button></span>
          </div>
        </div>
      </nav>
      <main className="content">{children}</main>
    </div>
  );
}
