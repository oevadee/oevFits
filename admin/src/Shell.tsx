import { personLines } from 'oev-design-system/tokens';
import { Avatar, IconButton } from 'oev-design-system/web';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import type { Page } from './App';
import { useCloset } from './closet';
import { avatarUrl } from './cloud/images';
import { activityUnseen } from './cloud/social';
import { useProfile } from './profile';
import { Link, usePath } from './router';
import { Icon } from './ui/icons';

type Place = { page: Page; href: string; label: string };
const NAV: Place[] = [
  { page: 'today', href: '/', label: 'Today' },
  { page: 'wardrobe', href: '/wardrobe', label: 'Wardrobe' },
  { page: 'friends', href: '/friends', label: 'Friends' },
  { page: 'history', href: '/history', label: 'History' },
];
const ADMIN: Place = { page: 'admin', href: '/admin', label: 'Admin' };

/**
 * The places of the phone's tabs in a bar, the same as on the web in every oev app. On a small screen they are behind a
 * menu button; styles.css picks which. Admin shows only for admins.
 */
export function Shell({ page, admin, email, children }: { page: Page; admin: boolean; email: string; children: ReactNode }) {
  const { userId } = useCloset();
  const { me } = useProfile();
  const name = (me && personLines(me).title) || email;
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

  const brand = <span className="brand"><Icon name="hanger" size={22} />oevFits</span>;
  const links = [...NAV, ...(admin ? [ADMIN] : [])].map((item) => (
    <Link key={item.page} href={item.href} aria-current={item.page === page ? 'page' : undefined} onClick={close}>
      {item.label}
      {item.page === 'friends' && unseen > 0 && <span className="dot" role="img" aria-label="New activity" />}
    </Link>
  ));

  return (
    <>
      <header className="top-bar">
        <div className="top-bar-content">
          {brand}
          <nav className="top-links" aria-label="Main">{links}</nav>
          <div className="top-end">
            <Link href="/profile" className="me" aria-label="Profile and settings" aria-current={page === 'profile' ? 'page' : undefined}>
              <Avatar name={name} url={avatarUrl(me?.avatarPath ?? null)} seed={userId} size={32} />
            </Link>
            <span className="menu-button">
              <IconButton icon={<Icon name="menu" />} label={unseen > 0 ? 'Menu, new activity' : 'Menu'} aria-haspopup="dialog" onPress={() => menu.current?.showModal()} />
              {unseen > 0 && <span className="dot" />}
            </span>
          </div>
        </div>
      </header>
      <main>{children}</main>
      <dialog ref={menu} className="menu" aria-label="Menu" onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}>
        <div className="menu-content">
          <div className="menu-head">
            {brand}
            <IconButton icon={<Icon name="close" />} label="Close menu" onPress={close} />
          </div>
          <nav className="menu-links" aria-label="Main">{links}</nav>
        </div>
      </dialog>
    </>
  );
}
