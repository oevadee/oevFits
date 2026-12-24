export const SYNC_KINDS = ['garments', 'garment_photos', 'outfits', 'wears', 'ratings'] as const;
/** In the order of sending and applying: what is referred to comes first. */
export type SyncKind = (typeof SYNC_KINDS)[number];

export type SyncProblem =
  /** No connection. Normal, so never shown as an error. */
  | 'offline'
  /** The sign-in has expired or was withdrawn. */
  | 'signed-out'
  /** The cloud project is paused or does not answer. */
  | 'unavailable'
  /** Some changes were refused and stay on the phone. */
  | 'refused'
  /** No room left for photos, here or in the cloud. */
  | 'full';

export type SyncStatus = {
  /** False when this build has no cloud settings. Then nothing about sync is shown. */
  configured: boolean;
  /** True once the phone knows whether it is signed in. Until then, nobody is asked to sign in. */
  checked: boolean;
  /** Null when signed out. The app works the same either way. */
  email: string | null;
  /** The id of the account, null whenever `email` is. */
  userId: string | null;
  /** The account of this phone, also when its sign-in has ended. Only to fill in the form. */
  knownEmail: string | null;
  running: boolean;
  /** Changes that have not reached the cloud. */
  waiting: number;
  /** Photos that are in the cloud but not on this phone yet. */
  downloading: number;
  lastSyncedAt: number | null;
  problem: SyncProblem | null;
};

export type DeleteResult = 'ok' | 'offline' | 'unavailable';

export type SignInResult =
  | 'ok'
  | 'wrong-password'
  | 'offline'
  | 'unavailable'
  /**
   * This phone belongs to another account, and the new one already holds a wardrobe. Signing in would
   * mix the two for good, so nothing was changed and nobody is signed in.
   */
  | 'other-account';

export type SignUpResult =
  | Exclude<SignInResult, 'wrong-password'>
  /** Signed up: the account waits for the link in the email before anyone can sign in. */
  | 'confirm'
  /** There is an account with this email. Sign in instead. */
  | 'exists'
  | 'weak-password'
  | 'bad-email'
  /** The project takes no new accounts. */
  | 'closed';

export type ResetResult =
  /** Asked for. Whether that email has an account is never said. */
  | 'sent'
  | 'bad-email'
  /** The cloud sends only so many emails in a while. */
  | 'too-many'
  | 'offline'
  | 'unavailable';

/** Why a call for friends and posts did not get through. */
export type CloudCallProblem = 'signed-out' | 'offline' | 'unavailable';
