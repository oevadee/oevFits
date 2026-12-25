'use client';

import { Loading } from 'oev-design-system/web';
import { type ReactNode, useState } from 'react';

import { ChooseUsername } from './ChooseUsername';
import { ClosetProvider } from './closet';
import { NewPassword } from './NewPassword';
import { ProfileProvider, useProfile } from './profile';
import { useSession } from './session';
import { Shell } from './Shell';
import { SignIn } from './SignIn';
import { openedResetLink } from './supabase';

/**
 * Around every page: the bar and the data of the person, or the sign-in. The session is in this browser only, so the
 * server sends the loading state and never sees anybody's data. It stays when another page opens.
 */
export function Site({ children }: { children: ReactNode }) {
  const session = useSession();
  const [resetting, setResetting] = useState(openedResetLink);

  if (session === undefined) return <div className="center"><Loading /></div>;
  if (!session) return <SignIn />;
  const email = session.user.email ?? '';
  if (resetting) return <NewPassword email={email} onDone={() => setResetting(false)} />;
  // Starts from nothing for another account.
  return <ProfileProvider key={session.user.id}><Pages userId={session.user.id} email={email}>{children}</Pages></ProfileProvider>;
}

function Pages({ userId, email, children }: { userId: string; email: string; children: ReactNode }) {
  const { isNew, isReady } = useProfile();
  if (!isReady) return <div className="center"><Loading /></div>;
  // Without an answer the site opens anyway, and each page says what it could not load.
  if (isNew) return <ChooseUsername userId={userId} />;
  return <ClosetProvider userId={userId}><Shell email={email}>{children}</Shell></ClosetProvider>;
}
