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
import { ProfileProvider, useProfile } from './profile';
import { navigate, usePath } from './router';
import { useSession } from './session';
import { ProfilePage } from './settings/ProfilePage';
import { Shell } from './Shell';
import { SignIn } from './SignIn';
import { PostPage } from './social/PostPage';
import { StealPage } from './social/StealPage';
import { openedResetLink } from './supabase';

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
  const [resetting, setResetting] = useState(openedResetLink);

  if (session === undefined) return <div className="center"><Loading /></div>;
  if (!session) return <SignIn />;
  const email = session.user.email ?? '';
  if (resetting) return <NewPassword email={email} onDone={() => setResetting(false)} />;
  // Starts from nothing for another account.
  return <ProfileProvider key={session.user.id}><Site userId={session.user.id} email={email} /></ProfileProvider>;
}

function Site({ userId, email }: { userId: string; email: string }) {
  const path = usePath();
  const { me, isReady } = useProfile();
  const [admin, setAdmin] = useState<boolean | undefined>(undefined);
  useEffect(() => void isAdmin().then(setAdmin, () => setAdmin(false)), []);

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

  if (!isReady) return <div className="center"><Loading /></div>;
  // Without an answer the site opens anyway, and each page says what it could not load.
  if (me && !me.username) return <ChooseUsername userId={userId} />;
  if (page === null || refused) return null;
  if (page === 'admin' && admin === undefined) return <div className="center"><Loading /></div>;

  return (
    <ClosetProvider userId={userId}>
      <Shell page={page} admin={admin === true} email={email}>
        {page === 'today' && <Today />}
        {page === 'wardrobe' && (adding ? <AddPiece /> : <Wardrobe editingId={editingId} />)}
        {page === 'friends' && (postId ? (stealing ? <StealPage key={postId} id={postId} /> : <PostPage key={postId} id={postId} />) : <Friends />)}
        {page === 'history' && <History />}
        {page === 'profile' && <ProfilePage />}
        {page === 'admin' && <AdminPanel path={path} />}
      </Shell>
    </ClosetProvider>
  );
}
