import type { ForgotResult, SignInProblem, SignInResult, SignUpResult } from 'oev-design-system/tokens';
import { SignIn as SharedSignIn } from 'oev-design-system/web';

import { openedDeadLink, supabase } from './supabase';
import { Icon } from './ui/icons';

type Failure = { status?: number; code?: string };

/** Why a call to the login failed, in the words that every oev app shares. */
function problemOf({ status, code }: Failure, otherwise?: SignInProblem): SignInProblem {
  if (status === 429) return 'busy';
  switch (code) {
    case 'email_not_confirmed': return 'unconfirmed';
    case 'invalid_credentials': return 'wrong-password';
    case 'user_already_exists':
    case 'email_exists': return 'exists';
    case 'weak_password': return 'weak-password';
    case 'email_address_invalid':
    case 'validation_failed': return 'bad-email';
    case 'signup_disabled':
    case 'email_provider_disabled': return 'closed';
  }
  if (otherwise) return otherwise;
  return navigator.onLine ? 'unavailable' : 'offline';
}

async function signIn(email: string, password: string): Promise<SignInResult> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error ? problemOf(error, error.status === 400 ? 'wrong-password' : undefined) : 'ok';
}

async function signUp(email: string, password: string): Promise<SignUpResult> {
  // The confirmation link brings people back to this site, where they then sign in.
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
  if (error) return problemOf(error, error.status === 422 ? 'bad-email' : undefined);
  // Signed in straight away when no confirmation is needed.
  return data.session ? 'ok' : 'confirm';
}

async function forgot(email: string): Promise<ForgotResult> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
  return error ? problemOf(error) : 'sent';
}

/** The shared sign-in page. The site opens by itself once there is a session. */
export function SignIn() {
  return (
    <div className="center">
      <SharedSignIn
        app="oevFits"
        logo={<span className="brand-mark big"><Icon name="hanger" size={32} /></span>}
        about="Your wardrobe, your outfits and your friends, the same as on your iPhone."
        problem={openedDeadLink ? 'That link was used already or is too old. Sign in, or ask for a new one.' : null}
        onSignIn={signIn}
        onSignUp={signUp}
        onForgot={forgot}
      />
    </div>
  );
}
