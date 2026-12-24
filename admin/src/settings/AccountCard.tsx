import { Button, Card, TextField } from 'oev-design-system/web';
import { type FormEvent, useEffect, useState } from 'react';

import { cleanUsername, USERNAME_MAX, usernameProblem } from '@/social/username';

import { useCloset } from '../closet';
import { claimUsername, removeAvatar, setAvatar, type AvatarResult } from '../cloud/account';
import { fetchFriends } from '../cloud/social';
import { useProfile } from '../profile';
import { Avatar } from '../ui/Avatar';
import { Confirm } from '../ui/Confirm';
import { FileButton } from '../ui/FileButton';
import { Problem } from '../ui/Problem';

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
    <Card className="profile-card" aria-label="Your profile">
      <span className="profile-ring"><Avatar person={{ ...account, userId, displayName }} size={96} /></span>
      <div>
        <h2 className="title">{displayName || `@${account.username}`}</h2>
        {displayName && <p className="muted">@{account.username}</p>}
      </div>
      <div className="stats3 profile-stats">
        {stats.map(({ label, value }) => <div key={label} className="stat"><strong>{value ?? '–'}</strong><span>{label}</span></div>)}
      </div>
      <div className="actions-row">
        <FileButton variant="soft" small label={account.avatarPath ? 'Change photo' : 'Add photo'} loading={busy} onFile={(file) => void run(() => setAvatar(userId, file))} />
        {account.avatarPath && (
          <Confirm label="Remove photo" title="Remove your photo?" message="Friends see the first letter of your name instead." yes="Remove photo" disabled={busy}
            onConfirm={() => void run(removeAvatar)} />
        )}
      </div>
      {problem && <Problem text={problem} />}
      <NameForm />
    </Card>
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
      <div className="input-row">
        <TextField className="grow" label="Name" value={typed} maxLength={NAME_MAX} placeholder="What should we call you?" autoComplete="given-name" autoCapitalize="words"
          onChangeText={(text) => { setTyped(text); setState('idle'); }} />
        <Button type="submit" variant="secondary" label="Save" loading={state === 'saving'} disabled={name === saved} />
      </div>
      {state === 'saved' && <p className="small muted" role="status">Saved.</p>}
      {state === 'failed' && <Problem text="That was not saved. Check your connection and try again." />}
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
    <Card title="Username">
      <form className="profile-form" onSubmit={submit}>
        <div className="input-row">
          <TextField className="grow" aria-label="Username" value={typed} maxLength={USERNAME_MAX + 1}
            onChangeText={(text) => { setTyped(text); setMessage(null); }} />
          <Button type="submit" variant="secondary" label="Change" loading={busy} disabled={!name || !!invalid || unchanged} />
        </div>
        <p className={shown.problem ? 'oev-error' : 'small muted'} role={shown.problem ? 'alert' : 'status'}>{shown.text}</p>
      </form>
    </Card>
  );
}
