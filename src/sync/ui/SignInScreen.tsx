import { useRouter } from 'expo-router';

import { SignIn } from '@/components';

import { resetPassword, signIn, signUp, useSyncStatus } from '..';

const OTHER_ACCOUNT = {
  problem:
    'The clothes on this phone belong to another account, and this one already has its own wardrobe. Sign in with the account you used before.',
};

/** `welcome`: the first screen of the app, before anyone is signed in. There is no way around it. */
export function SignInScreen({ welcome = false }: { welcome?: boolean }) {
  const router = useRouter();
  const { knownEmail } = useSyncStatus();
  const leave = () => {
    if (!welcome && router.canGoBack()) router.back();
    else router.replace('/');
  };
  return (
    <SignIn
      app="oevFits"
      about={
        welcome
          ? 'Sign in to keep your wardrobe in your account. It works offline afterwards, and a new phone gets everything back.'
          : undefined
      }
      // Still known when the sign-in has expired.
      email={knownEmail ?? undefined}
      onSignIn={async (email, password) => {
        const result = await signIn(email, password);
        return result === 'other-account' ? OTHER_ACCOUNT : result;
      }}
      onSignUp={async (email, password) => {
        const result = await signUp(email, password);
        return result === 'other-account' ? OTHER_ACCOUNT : result;
      }}
      onForgot={async (email) => {
        const result = await resetPassword(email);
        return result === 'too-many' ? 'busy' : result;
      }}
      // Syncing has already started.
      onDone={leave}
      onCancel={welcome ? undefined : leave}
    />
  );
}
