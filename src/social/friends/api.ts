import { callCloud } from '@/sync';

/** Somebody else's account, as far as anybody may see it. */
export type Person = { userId: string; username: string; displayName: string; avatarPath: string | null };
export type Relation = 'friend' | 'sent' | 'received' | 'none';
export type FriendEntry = Person & { state: Exclude<Relation, 'none'>; since: string };
export type SearchHit = Person & { relation: Relation };
export type Account = { username: string; displayName: string; avatarPath: string | null };
export type ClaimResult = 'ok' | 'taken' | 'invalid';

type PersonRow = { user_id: string; username: string; display_name: string | null; avatar_path?: string | null };

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

const toPerson = (row: PersonRow): Person => ({
  userId: text(row.user_id),
  username: text(row.username),
  displayName: text(row.display_name),
  avatarPath: text(row.avatar_path) || null,
});

const isRelation = (value: unknown): value is Relation =>
  value === 'friend' || value === 'sent' || value === 'received' || value === 'none';

/** Null for a row that is not an entry, such as one of a kind this version does not know. */
function toEntry(row: PersonRow & { state: unknown; since: unknown }): FriendEntry | null {
  const { state } = row;
  if (!isRelation(state) || state === 'none' || !text(row.user_id)) return null;
  return { ...toPerson(row), state, since: text(row.since) };
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/**
 * The account and friends as kept on the phone, which an older version of the app may have written.
 * Goes through the same checks as an answer of the cloud.
 */
export function storedFriends(value: unknown): { account: Account | undefined; friends: FriendEntry[] } {
  const saved = isObject(value) ? value : {};
  // No account kept is unknown, which asks the cloud again.
  const account = isObject(saved.account) && text(saved.account.username)
    ? {
      username: text(saved.account.username),
      displayName: text(saved.account.displayName),
      avatarPath: text(saved.account.avatarPath) || null,
    }
    : undefined;
  const friends = (Array.isArray(saved.friends) ? saved.friends : []).flatMap((entry: unknown) => {
    if (!isObject(entry)) return [];
    return toEntry({
      user_id: entry.userId as string, username: entry.username as string, display_name: entry.displayName as string | null,
      avatar_path: entry.avatarPath as string | null,
      state: entry.state, since: entry.since,
    }) ?? [];
  });
  return { account, friends };
}

/** Null until the owner chose a username. */
export async function fetchMyAccount(): Promise<Account | null> {
  const rows = await callCloud<{ username: string; display_name: string | null; avatar_path?: string | null }[]>('my_account');
  const row = rows?.[0];
  return row ? { username: row.username, displayName: row.display_name ?? '', avatarPath: text(row.avatar_path) || null } : null;
}

export async function claimUsername(username: string): Promise<ClaimResult> {
  const result = await callCloud<string>('claim_username', { p_username: username });
  return result === 'ok' || result === 'taken' ? result : 'invalid';
}

export async function searchAccounts(query: string): Promise<SearchHit[]> {
  const rows = await callCloud<(PersonRow & { relation: string })[]>('search_accounts', { p_query: query });
  return (rows ?? []).map((row) => ({ ...toPerson(row), relation: isRelation(row.relation) ? row.relation : 'none' }));
}

export async function fetchFriends(): Promise<FriendEntry[]> {
  const rows = await callCloud<(PersonRow & { state: string; since: string })[]>('my_friends');
  return (rows ?? []).flatMap((row) => toEntry(row) ?? []);
}

/** Accepts at once when the other side asked already. */
export async function requestFriend(userId: string): Promise<'sent' | 'friend' | 'unknown'> {
  const result = await callCloud<string>('request_friend', { p_user: userId });
  return result === 'sent' || result === 'friend' ? result : 'unknown';
}

export async function answerRequest(userId: string, accept: boolean): Promise<void> {
  await callCloud<string>('answer_friend_request', { p_user: userId, p_accept: accept });
}

/** Ends a friendship, or takes back a request. */
export async function removeFriend(userId: string): Promise<void> {
  await callCloud<void>('remove_friend', { p_user: userId });
}
