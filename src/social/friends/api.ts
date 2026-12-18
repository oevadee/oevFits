import { callCloud } from '@/sync';

/** Somebody else's account, as far as anybody may see it. */
export type Person = { userId: string; username: string; displayName: string };
export type Relation = 'friend' | 'sent' | 'received' | 'none';
export type FriendEntry = Person & { state: Exclude<Relation, 'none'>; since: string };
export type SearchHit = Person & { relation: Relation };
export type Account = { username: string; displayName: string };
export type ClaimResult = 'ok' | 'taken' | 'invalid';

type PersonRow = { user_id: string; username: string; display_name: string | null };

const toPerson = (row: PersonRow): Person => ({
  userId: row.user_id,
  username: row.username,
  displayName: row.display_name ?? '',
});

const isRelation = (value: unknown): value is Relation =>
  value === 'friend' || value === 'sent' || value === 'received' || value === 'none';

/** Null until the owner chose a username. */
export async function fetchMyAccount(): Promise<Account | null> {
  const rows = await callCloud<{ username: string; display_name: string | null }[]>('my_account');
  const row = rows?.[0];
  return row ? { username: row.username, displayName: row.display_name ?? '' } : null;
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
  return (rows ?? [])
    .filter((row) => row.state === 'friend' || row.state === 'sent' || row.state === 'received')
    .map((row) => ({ ...toPerson(row), state: row.state as FriendEntry['state'], since: row.since }));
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

/** What to call somebody: their name, or else their username. */
export const nameOf = (person: Pick<Person, 'username' | 'displayName'>): string =>
  person.displayName.trim() || `@${person.username}`;
