import { Loading } from 'oev-design-system/web';
import { useEffect, useState } from 'react';

import { AddPiece } from './add/AddPiece';
import { AdminPanel } from './admin/AdminPanel';
import { ChooseUsername } from './ChooseUsername';
import { isAdmin } from './admin/api';
import { Friends } from './app/Friends';
import { History } from './app/History';
import { Today } from './app/Today';
import { Wardrobe } from './app/Wardrobe';
import { ClosetProvider } from './closet';
import { NewPassword } from './NewPassword';
import { ProfileProvider } from './profile';
import { navigate, usePath } from './router';
import { useSession } from './session';
import { ProfilePage } from './settings/ProfilePage';
import { Shell } from './Shell';
import { SignIn } from './SignIn';
import { PostPage } from './social/PostPage';
import { StealPage } from './social/StealPage';
import { openedResetLink, supabase } from './supabase';

export type Page = 'today' | 'wardrobe' | 'friends' | 'history' | 'profile' | 'admin';

/** Every path the site knows. Anything else goes to Today. */
function pageOf(path: string): Page | null {
  if (path === '/' || path === '') return 'today';
  const first = path.split('/')[1];
  if (first === 'wardrobe' || first === 'friends' || first === 'history' || first === 'profile' || first === 'admin') return first;
  return null;
}

export function App() {
  const session = useSession();
  const path = usePath();
  const [admin, setAdmin] = useState<boolean | undefined>(undefined);
  // Undefined while checking. An account without a username picks one first, like in the app.
  const [named, setNamed] = useState<boolean | undefined>(undefined);

  const [resetting, setResetting] = useState(openedResetLink);

  const userId = session?.user.id;
  useEffect(() => {
    setAdmin(undefined);
    if (!userId) return;
    isAdmin().then(setAdmin, () => setAdmin(false));
    setNamed(undefined);
    supabase.rpc('my_account').then(
      ({ data, error }) => setNamed(error ? true : Array.isArray(data) && data.length > 0),
      () => setNamed(true),
    );
  }, [userId]);

  const page = pageOf(path);
  // Only an admin may stay on /admin. The database refuses everyone else anyway.
  const adding = path === '/wardrobe/add';
  const editingId = /^\/wardrobe\/edit\/([^/]+)$/.exec(path)?.[1] ?? null;
  // /friends/<post> is one fit check, /friends/<post>/steal its closest match from your own clothes.
  const [, , postId, postView] = page === 'friends' ? path.split('/') : [];
  const stealing = postView === 'steal';
  const refused = page === 'admin' && admin === false;
  useEffect(() => {
    if (page === null || refused) navigate('/', true);
  }, [page, refused]);

  if (session === undefined) return <div className="center"><Loading /></div>;
  if (!session || !userId) return <SignIn />;
  if (resetting) return <NewPassword email={session.user.email ?? ''} onDone={() => setResetting(false)} />;
  if (named === undefined) return <div className="center"><Loading /></div>;
  if (!named) return <ChooseUsername onDone={() => setNamed(true)} />;
  if (page === null || refused) return null;
  if (page === 'admin' && admin === undefined) return <div className="center"><Loading /></div>;

  return (
    <ClosetProvider userId={userId}><ProfileProvider>
      <Shell page={page} admin={admin === true} email={session.user.email ?? ''}>
        {page === 'today' && <Today />}
        {page === 'wardrobe' && (adding ? <AddPiece /> : <Wardrobe editingId={editingId} />)}
        {page === 'friends' && (postId ? (stealing ? <StealPage key={postId} id={postId} /> : <PostPage key={postId} id={postId} />) : <Friends />)}
        {page === 'history' && <History />}
        {page === 'profile' && <ProfilePage />}
        {page === 'admin' && <AdminPanel path={path} />}
      </Shell>
    </ProfileProvider></ClosetProvider>
  );
}
