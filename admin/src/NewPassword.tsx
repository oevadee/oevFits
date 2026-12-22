import { type FormEvent, useState } from 'react';

import { supabase } from './supabase';

/** Opened by the link in the "forgot password" email, which has already signed in. */
export function NewPassword({ email, onDone }: { email: string; onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: failure } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (!failure) return setSaved(true);
    if (failure.code === 'same_password') return setError('That is your old password. Choose another one.');
    if (failure.code === 'weak_password') return setError('Choose a longer password, of at least 8 characters.');
    setError('Could not save it. Try again, or ask for a new link.');
  };

  if (saved) {
    return (
      <div className="center">
        <div className="card narrow">
          <h1>Password changed</h1>
          <p className="muted" role="status">Use it in the iPhone app too. Here you are signed in already.</p>
          <button className="button" onClick={onDone}>Go to oevFits</button>
        </div>
      </div>
    );
  }
  return (
    <div className="center">
      <form className="card narrow" onSubmit={submit}>
        <h1>Choose a new password</h1>
        <p className="muted">For {email}.</p>
        {/* So that a password manager updates the right account. */}
        <input type="email" autoComplete="username" value={email} readOnly hidden />
        <label>
          New password
          <input
            type="password" autoComplete="new-password" minLength={8} value={password}
            onChange={(event) => setPassword(event.target.value)} required autoFocus
          />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
      </form>
    </div>
  );
}
