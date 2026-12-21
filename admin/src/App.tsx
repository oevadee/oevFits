import { useEffect, useState } from 'react';

import { AddPiece } from './add/AddPiece';
import { AdminPanel } from './admin/AdminPanel';
import { isAdmin } from './admin/api';
import { Friends } from './app/Friends';
import { History } from './app/History';
import { Today } from './app/Today';
import { Wardrobe } from './app/Wardrobe';
import { ClosetProvider } from './closet';
import { navigate, usePath } from './router';
import { useSession } from './session';
import { Shell } from './Shell';
import { SignIn } from './SignIn';

export type Page = 'today' | 'wardrobe' | 'friends' | 'history' | 'admin';

/** Every path the site knows. Anything else goes to Today. */
function pageOf(path: string): Page | null {
  if (path === '/' || path === '') return 'today';
  const first = path.split('/')[1];
  if (first === 'wardrobe' || first === 'friends' || first === 'history' || first === 'admin') return first;
  return null;
}

export function App() {
  const session = useSession();
  const path = usePath();
  const [admin, setAdmin] = useState<boolean | undefined>(undefined);

  const userId = session?.user.id;
  useEffect(() => {
    setAdmin(undefined);
    if (!userId) return;
    isAdmin().then(setAdmin, () => setAdmin(false));
  }, [userId]);

  const page = pageOf(path);
  // Only an admin may stay on /admin. The database refuses everyone else anyway.
  // Adding pieces on the web is admin-only until its cut-out step lands.
  const adding = path === '/wardrobe/add';
  const refused = (page === 'admin' || adding) && admin === false;
  useEffect(() => {
    if (page === null || refused) navigate('/', true);
  }, [page, refused]);

  if (session === undefined) return <div className="center muted">Loading…</div>;
  if (!session || !userId) return <SignIn />;
  if (page === null || refused) return null;
  if ((page === 'admin' || adding) && admin === undefined) return <div className="center muted">Checking access…</div>;

  return (
    <ClosetProvider userId={userId}>
      <Shell page={page} admin={admin === true} email={session.user.email ?? ''}>
        {page === 'today' && <Today />}
        {page === 'wardrobe' && (adding ? <AddPiece /> : <Wardrobe canAdd={admin === true} />)}
        {page === 'friends' && <Friends />}
        {page === 'history' && <History />}
        {page === 'admin' && <AdminPanel path={path} />}
      </Shell>
    </ClosetProvider>
  );
}
