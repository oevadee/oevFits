import { Loading } from 'oev-design-system/web';
import { useEffect, useState } from 'react';

import { AddPiece } from './add/AddPiece';
import { ChooseUsername } from './ChooseUsername';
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

export type Page = 'today' | 'wardrobe' | 'friends' | 'history' | 'profile';

/** Every path the site knows. Anything else goes to Today. */
function pageOf(path: string): Page | null {
  if (path === '/' || path === '') return 'today';
  const first = path.split('/')[1];
  if (first === 'wardrobe' || first === 'friends' || first === 'history' || first === 'profile') return first;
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
  const { isNew, isReady } = useProfile();

  const page = pageOf(path);
  const adding = path === '/wardrobe/add';
  const editingId = /^\/wardrobe\/edit\/([^/]+)$/.exec(path)?.[1] ?? null;
  // /friends/<post> is one fit check, /friends/<post>/steal its closest match from your own clothes.
  const [, , postId, postView] = page === 'friends' ? path.split('/') : [];
  const stealing = postView === 'steal';
  useEffect(() => {
    if (page === null) navigate('/', true);
  }, [page]);

  if (!isReady) return <div className="center"><Loading /></div>;
  // Without an answer the site opens anyway, and each page says what it could not load.
  if (isNew) return <ChooseUsername userId={userId} />;
  if (page === null) return null;

  return (
    <ClosetProvider userId={userId}>
      <Shell page={page} email={email}>
        {page === 'today' && <Today />}
        {page === 'wardrobe' && (adding ? <AddPiece /> : <Wardrobe editingId={editingId} />)}
        {page === 'friends' && (postId ? (stealing ? <StealPage key={postId} id={postId} /> : <PostPage key={postId} id={postId} />) : <Friends />)}
        {page === 'history' && <History />}
        {page === 'profile' && <ProfilePage />}
      </Shell>
    </ClosetProvider>
  );
}
