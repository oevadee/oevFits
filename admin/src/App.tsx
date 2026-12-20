import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

import { isAdmin } from './api';
import { Overview } from './pages/Overview';
import { Requests } from './pages/Requests';
import { Users } from './pages/Users';
import { SignIn } from './SignIn';
import { supabase } from './supabase';

type Tab = 'overview' | 'users' | 'requests';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Users' },
  { id: 'requests', label: 'Category requests' },
];

const tabFromHash = (): Tab => {
  const hash = window.location.hash.slice(1);
  return TABS.some((tab) => tab.id === hash) ? (hash as Tab) : 'overview';
};

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [admin, setAdmin] = useState<boolean | undefined>(undefined);
  const [tab, setTab] = useState<Tab>(tabFromHash);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    const onHash = () => setTab(tabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    setAdmin(undefined);
    if (!userId) return;
    isAdmin().then(setAdmin, () => setAdmin(false));
  }, [userId]);

  if (session === undefined) return <div className="center muted">Loading…</div>;
  if (!session) return <SignIn />;
  if (admin === undefined) return <div className="center muted">Checking access…</div>;

  const signOut = () => void supabase.auth.signOut();
  if (!admin) {
    return (
      <div className="center">
        <div className="card narrow">
          <h1>No access</h1>
          <p className="muted">{session.user.email} isn't an admin of oevFits.</p>
          <button className="button" onClick={signOut}>Sign out</button>
        </div>
      </div>
    );
  }

  return (
    <div className="shell">
      <header className="top">
        <div className="brand">oevFits <span className="muted">admin</span></div>
        <nav className="tabs">
          {TABS.map((item) => (
            <a key={item.id} href={`#${item.id}`} className={item.id === tab ? 'tab active' : 'tab'}>
              {item.label}
            </a>
          ))}
        </nav>
        <button className="link" onClick={signOut}>Sign out</button>
      </header>
      <main>
        {tab === 'overview' && <Overview />}
        {tab === 'users' && <Users />}
        {tab === 'requests' && <Requests />}
      </main>
    </div>
  );
}
