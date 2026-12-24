import { Button, Card, TextField } from 'oev-design-system/web';
import { type FormEvent, useState } from 'react';

import { cleanUsername, USERNAME_MAX, usernameProblem } from '@/social/username';

import { signOut } from './session';
import { supabase } from './supabase';

/**
 * Shown once, right after the first sign-in of an account that has no username yet: friends find
 * each other by it. Same rules and `claim_username` call as the iPhone app (src/social).
 */
export function ChooseUsername({ onDone }: { onDone: () => void }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = usernameProblem(typed);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const { data, error: failure } = await supabase.rpc('claim_username', { p_username: cleanUsername(typed) });
    setBusy(false);
    if (failure) return setError('Could not save it. Try again.');
    if (data === 'taken') return setError('Someone has that one already. Try another.');
    if (data !== 'ok') return setError('Only letters a to z, digits, _ and .');
    onDone();
  };

  return (
    <div className="center">
      <Card className="narrow"><form className="form" onSubmit={submit}>
        <h1>Pick a username</h1>
        <p className="muted">Friends find you by it. You can change it later in your profile.</p>
        <TextField label="Username" value={typed} onChangeText={setTyped} maxLength={USERNAME_MAX + 1} placeholder="adi.fits" error={error} required autoFocus />
        <Button type="submit" label="Save username" loading={busy} />
        <Button variant="quiet" label="Sign out" onPress={signOut} />
      </form></Card>
    </div>
  );
}
