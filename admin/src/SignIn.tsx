import { Button, Card, TextField } from 'oev-design-system/web';
import { type FormEvent, useRef, useState } from 'react';

import { openedDeadLink, supabase } from './supabase';

/** The same answers as the iPhone app's sign-in screen (src/sync/ui/SignInScreen.tsx). */
function signUpProblem(error: { status?: number; code?: string }): string {
  const code = error.code ?? '';
  if (code === 'user_already_exists' || code === 'email_exists') return 'There is an account with this email already. Sign in instead.';
  if (code === 'weak_password') return 'Choose a longer password, of at least 8 characters.';
  if (code === 'email_address_invalid' || code === 'validation_failed' || error.status === 422) return 'That email address does not look right.';
  if (code === 'signup_disabled' || code === 'email_provider_disabled') return 'oevFits takes no new accounts right now.';
  return 'Could not create the account. Try again.';
}

export function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    openedDeadLink ? 'That link was used already or is too old. Sign in, or ask for a new one.' : null,
  );
  const emailInput = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    if (creating) {
      // The confirmation link brings people back to this site, where they then sign in.
      const { data, error: failure } = await supabase.auth.signUp({
        email: email.trim(), password, options: { emailRedirectTo: location.origin },
      });
      setBusy(false);
      if (failure) return setError(signUpProblem(failure));
      if (!data.session) {
        // Signed in straight away when no confirmation is needed; otherwise wait for the email.
        setCreating(false);
        setPassword('');
        setNotice('Almost there. Open the link in the email we sent you, then sign in here.');
      }
      return;
    }
    const { error: failure } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (failure) setError(failure.status === 400 ? 'Wrong email or password.' : 'Could not sign in. Try again.');
  };

  const forgot = async () => {
    setNotice(null);
    setError(null);
    // Shows the browser's own words when the email is missing or wrong.
    if (!emailInput.current?.reportValidity()) return;
    setBusy(true);
    const { error: failure } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin });
    setBusy(false);
    if (failure) {
      return setError(failure.status === 429
        ? 'Too many emails were asked for just now. Wait a while, then try again.'
        : 'The email could not be sent. Try again later.');
    }
    // The same words for every email, so that nobody learns who has an account.
    setNotice('If there is an account with this email, a link for a new password is on its way.');
  };

  const flip = () => {
    setCreating((value) => !value);
    setError(null);
    setNotice(null);
  };

  return (
    <div className="center">
      <Card className="narrow"><form className="form" onSubmit={submit}>
        <h1>oevFits</h1>
        <p className="muted">{creating ? 'Create your oevFits account. It works in the iPhone app too.' : 'Sign in with your oevFits account.'}</p>
        <TextField ref={emailInput} label="Email" type="email" autoComplete="email" value={email} onChangeText={setEmail} required />
        <TextField label="Password" type="password" autoComplete={creating ? 'new-password' : 'current-password'} minLength={creating ? 8 : undefined}
          note={creating ? 'At least 8 characters.' : undefined} value={password} onChangeText={setPassword} required />
        {notice && <p className="muted" role="status">{notice}</p>}
        {error && <p className="oev-error" role="alert">{error}</p>}
        <Button type="submit" label={creating ? 'Create account' : 'Sign in'} loading={busy} />
        {!creating && <Button variant="quiet" label="Forgot password?" disabled={busy} onPress={() => void forgot()} />}
        <Button variant="quiet" label={creating ? 'I have an account' : 'Create an account'} onPress={flip} />
      </form></Card>
    </div>
  );
}
