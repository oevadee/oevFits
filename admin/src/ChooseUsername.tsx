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
      <form className="card narrow" onSubmit={submit}>
        <h1>Pick a username</h1>
        <p className="muted">Friends find you by it. You can change it later in the iPhone app.</p>
        <label>
          Username
          <input
            value={typed} onChange={(event) => setTyped(event.target.value)} maxLength={USERNAME_MAX + 1}
            autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="e.g. adi.fits" required autoFocus
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="button" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Continue'}</button>
        <button className="link" type="button" onClick={signOut}>Sign out</button>
      </form>
    </div>
  );
}
