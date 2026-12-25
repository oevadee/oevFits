import { createClient } from '@supabase/supabase-js';
import { File, UploadType } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

import type { CloudRow } from './rows';
import type { SyncKind } from './types';

export type Failure =
  /** No answer at all. */
  | 'network'
  /** It answers, but not now: 5xx, 540 of a paused project, 429. */
  | 'unavailable'
  /** The token was not accepted. A new one may help. */
  | 'auth'
  | 'signed-out'
  /** This request will never be accepted. */
  | 'refused'
  | 'full'
  /** The app went to the background, or somebody else signs in. */
  | 'stopped';

/** Carries no details of the request, so that it can be logged. */
export class CloudError extends Error {
  constructor(readonly failure: Failure, detail = '') {
    super(`Sync: ${failure}${detail && ` (${detail})`}`);
    this.name = 'CloudError';
  }
}

export type User = { id: string; email: string };
export type CloudSignIn = User | 'wrong-password';
export type CloudReset = 'sent' | 'bad-email' | 'too-many';
/** `confirm`: the account exists, and waits for the link in the email. */
export type CloudSignUp = User | 'confirm' | 'exists' | 'weak-password' | 'bad-email' | 'closed';

/** Where the links in emails open: the web app. Supabase must list it under Redirect URLs. */
const WEB_URL = 'https://oev-fits.vercel.app';

const BUCKET = 'garments';
/** Copies of cutouts and outfit photos that friends may see. */
const POSTS = 'posts';
/** Profile pictures. Public, so that anybody who has a path sees the picture without asking. */
export const AVATARS = 'avatars';
const SIGNED_FOR = 60 * 60 * 24;
const SESSION_KEY = 'oevfits-session';
const REQUEST_TIMEOUT = 30_000;
const FILE_TIMEOUT = 180_000;

const CONTENT_TYPES: Record<string, string> = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' };

/**
 * The session in the keychain. expo-secure-store hands the value to SecItemAdd as it is, on iOS
 * without a limit of 2048 bytes, so it needs no splitting. Readable from the first unlock on, and
 * never copied to another phone: two phones with one refresh token would sign each other out.
 */
function createSessionStore() {
  const options = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
  const cache = new Map<string, string | null>();
  return {
    async getItem(key: string): Promise<string | null> {
      const cached = cache.get(key);
      if (cached !== undefined) return cached;
      const value = await SecureStore.getItemAsync(key, options);
      if (!cache.has(key)) cache.set(key, value);
      return cache.get(key) ?? null;
    },
    async setItem(key: string, value: string): Promise<void> {
      cache.set(key, value);
      await SecureStore.setItemAsync(key, value, options);
    },
    async removeItem(key: string): Promise<void> {
      cache.set(key, null);
      await SecureStore.deleteItemAsync(key, options);
    },
  };
}

/** Gives up after a while, also when the answer stops halfway. A request that hangs would end all syncing. */
async function request(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    const body = await response.text();
    const { status, statusText, headers } = response;
    const url = String(input);
    if (url.includes('grant_type=refresh_token') && !response.ok && !isRejection(status, body)) {
      // auth-js drops the session for any answer that it does not know as temporary, such as 429,
      // 540, or the page of a hotel's wifi. Only a clear no of the server may end the sign-in.
      throw new TypeError(`No usable answer (${status})`);
    }
    if (url.includes('/token?') && response.ok) {
      // Without the server's time, auth-js counts from now on this phone. Otherwise a phone whose
      // clock is an hour ahead would renew its token before every request.
      const { expires_at: _, ...session } = parseJson(body);
      return new Response(JSON.stringify(session), { status, statusText, headers });
    }
    return new Response(body === '' ? null : body, { status, statusText, headers });
  } finally {
    clearTimeout(timer);
  }
}

function isRejection(status: number, body: string): boolean {
  if (![400, 401, 403].includes(status)) return false;
  const answer = parseJson(body);
  return typeof (answer.error_code ?? answer.code ?? answer.error) === 'string';
}

function parseJson(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** `code` is the one of Postgres or PostgREST, or the statusCode that Storage puts in its answer. */
function toError(status: number, code = '', message = ''): CloudError {
  const detail = `${status} ${code}`.trim();
  if (!status) return new CloudError('network');
  if (status === 413 || code === '413') return new CloudError('refused', detail);
  if (status === 507 || code === '507' || (/storage/i.test(message) && /quota|exceed/i.test(message))) {
    return new CloudError('full', detail);
  }
  if (status === 402 || status === 429 || status >= 500) return new CloudError('unavailable', detail);
  // Storage answers 400 for an expired token, and uses the same code when a policy refuses.
  if (status === 401 || ((code === '401' || code === '403') && !/row-level/i.test(message))) {
    return new CloudError('auth', detail);
  }
  return new CloudError('refused', detail);
}

/** The whole table is the problem, not a row in it. */
const isSchemaProblem = (status: number, code = '') => status === 404 || code.startsWith('PGRST2');

export type Cloud = ReturnType<typeof createCloud>;

/** Everything sync asks of Supabase. Throws a CloudError for whatever goes wrong there. */
export function createCloud(url: string, key: string) {
  const base = url.replace(/\/+$/, '');
  const store = createSessionStore();
  const client = createClient(base, key, {
    auth: {
      storage: store,
      storageKey: SESSION_KEY,
      persistSession: true,
      detectSessionInUrl: false,
      // Without its timer. The token is renewed when a run needs it, and runs are in the foreground.
      autoRefreshToken: false,
    },
    // A run has its own rules for trying again.
    db: { retry: false },
    global: { fetch: request },
  });
  /** A sign-out that the server has not answered yet. Finishing late, it would end the next sign-in. */
  let leaving: Promise<unknown> = Promise.resolve();
  const bucket = client.storage.from(BUCKET);

  async function getSession(renew = false): Promise<{ token: string; user: User }> {
    let result;
    try {
      result = await (renew ? client.auth.refreshSession() : client.auth.getSession());
    } catch {
      // The keychain is locked until the phone is unlocked once.
      throw new CloudError('network', 'keychain');
    }
    const { data: { session }, error } = result;
    if (session) return { token: session.access_token, user: { id: session.user.id, email: session.user.email ?? '' } };
    if (!error) throw new CloudError('signed-out');
    if (error.name === 'AuthRetryableFetchError' || error.name === 'AuthRefreshDiscardedError') {
      throw new CloudError(error.status ? 'unavailable' : 'network');
    }
    throw new CloudError('signed-out');
  }

  /** Never sends anything without a session, and renews the token once when it is not accepted. */
  async function authorized<T>(task: (token: string) => Promise<T>): Promise<T> {
    const { token } = await getSession();
    const attempt = async (current: string) => {
      try {
        return { value: await task(current) };
      } catch (error) {
        if (error instanceof CloudError && error.failure === 'auth') return null;
        throw error;
      }
    };
    const result = (await attempt(token)) ?? (await attempt((await getSession(true)).token));
    if (!result) throw new CloudError('unavailable', 'the new token was not accepted either');
    return result.value;
  }

  const headers = (token: string) => ({ apikey: key, Authorization: `Bearer ${token}` });
  const objectUrl = (userId: string, path: string, bucketName = BUCKET) =>
    `${base}/storage/v1/object/${bucketName}/${[userId, ...path.split('/')].map(encodeURIComponent).join('/')}`;

  async function withTimeout<T>(task: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FILE_TIMEOUT);
    try {
      return await task(controller.signal);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Streams a file from disk to <user id>/<path> of a bucket. One that is there already counts as sent. */
  const uploadFile = (bucketName: string, userId: string, path: string, file: File): Promise<void> =>
    authorized(async (token) => {
      const answer = await withTimeout((signal) =>
        file.upload(objectUrl(userId, path, bucketName), {
          httpMethod: 'POST',
          uploadType: UploadType.BINARY_CONTENT,
          // A background session would go on for days without anyone waiting for it.
          sessionType: 'foreground',
          headers: {
            ...headers(token),
            'Content-Type': CONTENT_TYPES[path.slice(path.lastIndexOf('.') + 1)] ?? 'application/octet-stream',
            'x-upsert': 'false',
          },
          signal,
        }),
      ).catch(() => {
        throw new CloudError('network');
      });
      if (answer.status >= 200 && answer.status < 300) return;
      const { statusCode, message } = parseJson(answer.body);
      if (answer.status === 409 || String(statusCode) === '409') return;
      throw toError(answer.status, String(statusCode ?? ''), String(message ?? ''));
    });

  async function isStored(userId: string, path: string): Promise<boolean> {
    const at = path.lastIndexOf('/');
    return authorized(async () => {
      const { data, error } = await bucket.list(`${userId}/${path.slice(0, at)}`);
      if (error) throw toError(error.status ?? 0, error.statusCode, error.message);
      return data.some(({ name }) => name === path.slice(at + 1));
    });
  }

  return {
    getUser: async (): Promise<User> => (await getSession()).user,

    async signIn(email: string, password: string): Promise<CloudSignIn> {
      await leaving;
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (data.user) return { id: data.user.id, email: data.user.email ?? email };
      const status = error?.status ?? 0;
      if (status >= 400 && status < 500 && status !== 429) return 'wrong-password';
      throw new CloudError(status ? 'unavailable' : 'network');
    },

    /** A new account. With email confirmation on, there is no session until the link is opened. */
    async signUp(email: string, password: string): Promise<CloudSignUp> {
      await leaving;
      const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: WEB_URL } });
      if (data.session && data.user) return { id: data.user.id, email: data.user.email ?? email };
      if (!error) return 'confirm';
      const status = error.status ?? 0;
      const code = 'code' in error ? String(error.code ?? '') : '';
      if (code === 'user_already_exists' || code === 'email_exists') return 'exists';
      if (code === 'weak_password') return 'weak-password';
      if (code === 'email_address_invalid' || code === 'validation_failed') return 'bad-email';
      if (code === 'signup_disabled' || code === 'email_provider_disabled') return 'closed';
      if (status === 422) return 'bad-email';
      throw new CloudError(status ? 'unavailable' : 'network');
    },

    /** Sends a link to the web app, which asks for the new password. */
    async resetPassword(email: string): Promise<CloudReset> {
      const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: WEB_URL });
      if (!error) return 'sent';
      const status = error.status ?? 0;
      if (status === 429) return 'too-many';
      if (error.code === 'email_address_invalid' || error.code === 'validation_failed') return 'bad-email';
      throw new CloudError(status ? 'unavailable' : 'network');
    },

    /** The phone forgets the session in any case. Telling the server is a courtesy. */
    async signOut(): Promise<void> {
      let timer: ReturnType<typeof setTimeout> | undefined;
      leaving = client.auth.signOut({ scope: 'local' }).catch(() => {});
      try {
        await Promise.race([
          leaving,
          new Promise((resolve) => { timer = setTimeout(resolve, 5000); }),
        ]);
      } catch {
        // Offline, or the session was gone already.
      }
      clearTimeout(timer);
      await store.removeItem(SESSION_KEY);
    },

    /** Sends rows. The cloud keeps the newest version of each, so repeating this is harmless. */
    upsert: (kind: SyncKind | 'profiles', rows: CloudRow[]): Promise<void> =>
      authorized(async () => {
        const { error, status } = await client.from(kind).upsert(rows, { onConflict: 'user_id,id' });
        if (!error) return;
        if (isSchemaProblem(status, error.code)) throw new CloudError('unavailable', `${kind} ${status} ${error.code}`);
        throw toError(status, error.code, error.message);
      }),

    /** The next rows after `rev`, in the order in which the cloud accepted them. */
    fetchAfter: (kind: SyncKind | 'profiles', rev: number, limit: number): Promise<(CloudRow & { rev: number })[]> =>
      authorized(async () => {
        const { data, error, status } = await client.from(kind).select('*').gt('rev', rev).order('rev').limit(limit);
        if (!error) return data as (CloudRow & { rev: number })[];
        const failure = toError(status, error.code, error.message);
        // There is no row to blame when reading.
        throw failure.failure === 'refused' ? new CloudError('unavailable', failure.message) : failure;
      }),

    /** Calls a database function. Social features live there, so that nobody reads more than they may. */
    rpc: <T>(name: string, args: Record<string, unknown> = {}): Promise<T> =>
      authorized(async () => {
        const { data, error, status } = await client.rpc(name, args);
        if (!error) return data as T;
        if (isSchemaProblem(status, error.code)) throw new CloudError('unavailable', `${name} ${status} ${error.code}`);
        throw toError(status, error.code, error.message);
      }),

    /** The other apps that this login is for, such as oevPets. */
    otherApps(): Promise<string[]> {
      return this.rpc<string[]>('my_other_apps');
    },

    /**
     * Deletes every row and photo of oevFits. The login goes with it when no other app uses it, or when
     * the person leaves everywhere, which empties the other apps too.
     */
    deleteAccount: (everywhere: boolean): Promise<void> =>
      authorized(async (token) => {
        const response = await request(`${base}/functions/v1/delete-account`, {
          method: 'POST',
          headers: { ...headers(token), 'Content-Type': 'application/json' },
          body: JSON.stringify({ app: 'fits', everywhere }),
        })
          .catch(() => {
            throw new CloudError('network');
          });
        if (response.ok) return;
        const answer = parseJson(await response.text());
        throw toError(response.status, String(answer.code ?? ''), String(answer.error ?? answer.message ?? ''));
      }),

    async hasWardrobe(): Promise<boolean> {
      return (await this.fetchAfter('garments', 0, 1)).length > 0 || (await this.fetchAfter('outfits', 0, 1)).length > 0;
    },

    /** One that is there already counts as sent: a path is always the same picture. */
    upload: (userId: string, path: string, file: File): Promise<void> => uploadFile(BUCKET, userId, path, file),

    /** A file of a post, at <user id>/<path>. */
    uploadPostFile: (userId: string, path: string, file: File): Promise<void> => uploadFile(POSTS, userId, path, file),

    /** A profile picture, at <user id>/<path>. */
    uploadAvatar: (userId: string, path: string, file: File): Promise<void> => uploadFile(AVATARS, userId, path, file),

    /** Full paths, with the owner's id first. Missing files are fine. */
    removeAvatars: (paths: string[]): Promise<void> =>
      authorized(async () => {
        if (paths.length === 0) return;
        const { error } = await client.storage.from(AVATARS).remove(paths);
        if (error) throw toError(error.status ?? 0, error.statusCode, error.message);
      }),

    /** Full paths, with the owner's id first. Missing files are fine. */
    removePostFiles: (paths: string[]): Promise<void> =>
      authorized(async () => {
        if (paths.length === 0) return;
        const { error } = await client.storage.from(POSTS).remove(paths);
        if (error) throw toError(error.status ?? 0, error.statusCode, error.message);
      }),

    /** Links that work for a day, by full path. Files the caller may not see are left out. */
    signPostFiles: (paths: string[]): Promise<Map<string, string>> =>
      authorized(async () => {
        const links = new Map<string, string>();
        if (paths.length === 0) return links;
        const { data, error } = await client.storage.from(POSTS).createSignedUrls(paths, SIGNED_FOR);
        if (error) throw toError(error.status ?? 0, error.statusCode, error.message);
        for (const { path, signedUrl } of data) if (path && signedUrl) links.set(path, signedUrl);
        return links;
      }),

    /** Files that are not there are fine. */
    remove: (userId: string, paths: string[]): Promise<void> =>
      authorized(async () => {
        const { error } = await bucket.remove(paths.map((path) => `${userId}/${path}`));
        if (error) throw toError(error.status ?? 0, error.statusCode, error.message);
      }),

    /** Downloads to `target`, replacing it. Resolves to false when the cloud has no such file. */
    async download(userId: string, path: string, target: File): Promise<boolean> {
      let isKnown = false;
      return authorized(async (token) => {
        try {
          await withTimeout((signal) =>
            File.downloadFileAsync(objectUrl(userId, path), target, { headers: headers(token), idempotent: true, signal }),
          );
          return true;
        } catch (error) {
          // The only thing it tells about the answer is the status, inside the message.
          const status = Number(/status (\d{3})/.exec(String(error))?.[1] ?? 0);
          if (![400, 403, 404].includes(status)) throw toError(status);
          // Storage answers 400 both for a missing file and for an expired token.
          if (isKnown) throw new CloudError('unavailable', String(status));
          isKnown = await isStored(userId, path);
          if (isKnown) throw new CloudError('auth', String(status));
          return false;
        }
      });
    },
  };
}
