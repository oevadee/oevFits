import { type FormEvent, useEffect, useState } from 'react';

import { cleanUsername, USERNAME_MAX, usernameProblem } from '@/social/username';

import { useCloset } from '../closet';
import { claimUsername, removeAvatar, setAvatar, type AvatarResult } from '../cloud/account';
import { fetchFriends } from '../cloud/social';
import { useProfile } from '../profile';
import { Avatar } from '../ui/Avatar';

/** As on the phone (src/profile/name.ts). */
const NAME_MAX = 40;

const PICTURE_PROBLEMS: Record<Exclude<AvatarResult, 'ok'>, string> = {
  unreadable: 'That photo could not be opened. Try a JPEG or PNG; HEIC photos open in Safari only.',
  failed: 'That picture was not saved. Check your connection and try again.',
};

/** Picture, name and a few numbers. */
export function AccountCard() {
  const { closet, userId } = useCloset();
  const { account, profile, reload } = useProfile();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [friends, setFriends] = useState<number | null>(null);
  useEffect(() => {
    fetchFriends().then((list) => setFriends(list.filter(({ state }) => state === 'friend').length), () => {});
  }, []);
  if (!account || !profile) return null;

  const run = async (task: () => Promise<AvatarResult>) => {
    setBusy(true);
    setProblem(null);
    const result = await task();
    if (result === 'ok') await reload();
    else setProblem(PICTURE_PROBLEMS[result]);
    setBusy(false);
  };
  const displayName = profile.display_name;
  const stats = [
    { label: 'Pieces', value: closet?.garments.size },
    { label: 'Fits worn', value: closet?.wears.size },
    { label: 'Friends', value: friends },
  ];

  return (
    <section className="card stack-s profile-card" aria-label="Your profile">
      <span className="profile-ring"><Avatar person={{ ...account, userId, displayName }} size={96} /></span>
      <div>
        <h2 className="title">{displayName || `@${account.username}`}</h2>
        {displayName && <p className="muted">@{account.username}</p>}
      </div>
      <div className="stats3 profile-stats">
        {stats.map(({ label, value }) => <div key={label} className="stat"><strong>{value ?? '–'}</strong><span>{label}</span></div>)}
      </div>
      <div className="actions-row">
        <label className={busy ? 'button small-button file-button busy' : 'button small-button file-button'}>
          {busy ? 'Saving…' : account.avatarPath ? 'Change photo' : 'Add photo'}
          <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(event) => {
            const file = event.target.files?.[0];
            // So that choosing the same file again counts too.
            event.target.value = '';
            if (file) void run(() => setAvatar(userId, file));
          }} />
        </label>
        {account.avatarPath && <button className="link small" disabled={busy} onClick={() => void run(removeAvatar)}>Remove photo</button>}
      </div>
      {problem && <p className="error small" role="alert">{problem}</p>}
      <NameForm />
    </section>
  );
}

function NameForm() {
  const { profile, change } = useProfile();
  const saved = profile?.display_name ?? '';
  const [typed, setTyped] = useState(saved);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const name = typed.trim();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (state === 'saving' || name === saved) return;
    setState('saving');
    try {
      await change(() => ({ display_name: name }));
      setTyped(name);
      setState('saved');
    } catch {
      setState('failed');
    }
  };

  return (
    <form className="profile-form" onSubmit={submit}>
      <label>
        Name
        <span className="input-row">
          <input value={typed} maxLength={NAME_MAX} placeholder="What should we call you?" autoComplete="given-name"
            onChange={(event) => { setTyped(event.target.value); setState('idle'); }} />
          <button className="button small-button" disabled={state === 'saving' || name === saved}>{state === 'saving' ? 'Saving…' : 'Save'}</button>
        </span>
      </label>
      {state === 'saved' && <p className="small muted" role="status">Saved.</p>}
      {state === 'failed' && <p className="error small" role="alert">That was not saved. Check your connection and try again.</p>}
    </form>
  );
}

/** The username friends know you by, and a way to change it. */
export function UsernameCard() {
  const { account, reload } = useProfile();
  const [typed, setTyped] = useState(account?.username ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; problem: boolean } | null>(null);
  const name = cleanUsername(typed);
  const invalid = name ? usernameProblem(name) : null;
  const unchanged = name === account?.username;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !name || invalid || unchanged) return;
    setBusy(true);
    setMessage(null);
    const problem = await claimUsername(name).catch(() => 'Could not save it. Try again.');
    if (!problem) {
      setTyped(name);
      await reload();
    }
    setMessage(problem ? { text: problem, problem: true } : { text: `Friends now find you as @${name}.`, problem: false });
    setBusy(false);
  };
  const shown = message ?? (invalid ? { text: invalid, problem: true } : { text: '3 to 20 letters, digits, _ or . Friends find you by it.', problem: false });

  return (
    <section className="card stack-s">
      <h2 className="title-s">Username</h2>
      <form className="profile-form" onSubmit={submit}>
        <span className="input-row">
          <input aria-label="Username" value={typed} maxLength={USERNAME_MAX + 1} autoCapitalize="none" autoCorrect="off" spellCheck={false}
            onChange={(event) => { setTyped(event.target.value); setMessage(null); }} />
          <button className="button small-button" disabled={busy || !name || !!invalid || unchanged}>{busy ? 'Saving…' : 'Change'}</button>
        </span>
        <p className={shown.problem ? 'error small' : 'small muted'} role={shown.problem ? 'alert' : 'status'}>{shown.text}</p>
      </form>
    </section>
  );
}
