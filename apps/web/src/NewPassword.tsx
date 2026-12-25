import { Button, Card, Page, TextField } from 'oev-design-system/web';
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
      <main>
        <Page title="Password changed" width="form">
          <p className="muted" role="status">Use it in the iPhone app too. Here you are signed in already.</p>
          <Button label="Go to oevFits" onPress={onDone} />
        </Page>
      </main>
    );
  }
  return (
    <main>
      <Page title="Choose a new password" subtitle={`For ${email}.`} width="form">
        <Card>
          <form className="oev-form" onSubmit={submit}>
            {/* So that a password manager updates the right account. */}
            <input type="email" autoComplete="username" value={email} readOnly hidden />
            <TextField label="New password" type="password" autoComplete="new-password" minLength={8} note="At least 8 characters." error={error}
              value={password} onChangeText={setPassword} required autoFocus />
            <Button type="submit" label="Save password" loading={busy} />
          </form>
        </Card>
      </Page>
    </main>
  );
}
