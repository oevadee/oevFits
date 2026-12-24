import { Button, IconButton } from 'oev-design-system/web';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import type { Page } from './App';
import { useCloset } from './closet';
import { activityUnseen } from './cloud/social';
import { useProfile } from './profile';
import { Link, usePath } from './router';
import { signOut } from './session';
import { Avatar } from './ui/Avatar';
import { Icon, type IconName } from './ui/icons';

const NAV: { page: Page; href: string; label: string; icon: IconName }[] = [
  { page: 'today', href: '/', label: 'Today', icon: 'today' },
  { page: 'wardrobe', href: '/wardrobe', label: 'Wardrobe', icon: 'wardrobe' },
  { page: 'friends', href: '/friends', label: 'Friends', icon: 'friends' },
  { page: 'history', href: '/history', label: 'History', icon: 'history' },
];

/**
 * The sidebar in place of the phone's tab bar. On a small screen it is a menu behind a button; styles.css picks which.
 * Admin shows only for admins.
 */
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

  const path = usePath();
  const menu = useRef<HTMLDialogElement>(null);
  const close = () => menu.current?.close();
  useEffect(close, [path]);
  useEffect(() => {
    // An open menu blocks the page, so it cannot stay when the screen turns wide. Same width as in styles.css.
    const wide = window.matchMedia('(min-width: 641px)');
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, []);

  const brand = <div className="brand"><span className="brand-mark"><Icon name="hanger" size={22} /></span>oevFits</div>;
  const places = (
    <>
      {NAV.map((item) => (
        <Link key={item.page} href={item.href} className={item.page === page ? 'nav active' : 'nav'} aria-current={item.page === page ? 'page' : undefined} onClick={close}>
          <Icon name={item.icon} />
          {item.label}
          {item.page === 'friends' && unseen > 0 && <span className="dot" role="img" aria-label="New activity" />}
        </Link>
      ))}
      {admin && (
        <Link href="/admin" className={page === 'admin' ? 'nav active' : 'nav'} aria-current={page === 'admin' ? 'page' : undefined} onClick={close}>
          <Icon name="admin" />Admin
        </Link>
      )}
      <div className="grow" />
      <p className="sidebar-note small muted"><Icon name="phone" size={16} />Reminders and backup are in the iPhone app. Everything else syncs both ways.</p>
      <div className="me">
        <Link href="/profile" className="me-link" aria-current={page === 'profile' ? 'page' : undefined} onClick={close}>
          <Avatar person={{ userId, username: account?.username ?? email, displayName, avatarPath: account?.avatarPath ?? null }} />
          <span className="me-text"><span className="me-name">{name}</span><span className="small muted">Profile and settings</span></span>
        </Link>
        <Button variant="quiet" small label="Sign out" onPress={signOut} />
      </div>
    </>
  );

  return (
    <div className="layout">
      <header className="top-bar">
        {brand}
        <span className="menu-button">
          <IconButton icon={<Icon name="menu" />} label={unseen > 0 ? 'Menu, new activity' : 'Menu'} aria-haspopup="dialog" onPress={() => menu.current?.showModal()} />
          {unseen > 0 && <span className="dot" />}
        </span>
      </header>
      <nav className="sidebar" aria-label="Main">
        {brand}
        {places}
      </nav>
      <main className="content">{children}</main>
      <dialog ref={menu} className="menu" aria-label="Menu" onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}>
        <nav className="menu-content" aria-label="Main">
          <div className="menu-head">
            {brand}
            <IconButton icon={<Icon name="close" />} label="Close menu" onPress={close} />
          </div>
          {places}
        </nav>
      </dialog>
    </div>
  );
}
