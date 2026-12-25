import { CATEGORIES, PATTERNS, type Category, type GarmentColor, type Level, type Pattern, type Slot } from '@oevfits/core/wardrobe/types';

import { supabase } from '../supabase';

/**
 * Friends and fit checks, through the same database functions as the phone. The feed holds only posts
 * that their owners shared, and only theirs and their friends': wardrobes and outfits never leave
 * their owner's rows.
 */
export type Person = { userId: string; username: string; displayName: string; avatarPath: string | null };
/** One piece of a shared outfit: a copy of its cutout, and what Steal the look needs to match it. Nothing names it. */
export type PostItem = {
  slot: Slot; category: Category; colors: GarmentColor[]; pattern: Pattern; warmth: Level; path: string; width: number; height: number;
};
export type PostWeather = { feelsDay: number; text: string };
export type Post = Person & {
  id: string;
  date: string;
  items: PostItem[];
  weather: PostWeather | null;
  photoPath: string | null;
  createdAt: string;
  hearts: number;
  hearted: boolean;
  comments: number;
  mine: boolean;
};
export type Comment = Person & { id: string; body: string; createdAt: string; canDelete: boolean };
export type Friend = Person & { state: 'friend' | 'sent' | 'received'; since: string };
export type ActivityKind = 'request' | 'accepted' | 'hearts' | 'comment';
export type Activity = { kind: ActivityKind; at: string; actor: Person; others: number; postId: string | null; body: string | null };

type Row = Record<string, unknown>;
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

const personOf = (row: Row, id = row.user_id): Person => ({
  userId: text(id), username: text(row.username), displayName: text(row.display_name), avatarPath: text(row.avatar_path) || null,
});

/** Their name, or else their username. */
export const nameOf = (person: Person) => person.displayName.trim() || `@${person.username}`;

function toPost(row: Row): Post {
  const weather = typeof row.weather === 'object' && row.weather !== null ? (row.weather as Row) : null;
  const items = (Array.isArray(row.items) ? (row.items as Row[]) : []).flatMap((item): PostItem[] => {
    const category = text(item.category) as Category;
    if (!CATEGORIES.includes(category) || !text(item.path)) return [];
    const pattern = text(item.pattern) as Pattern;
    const warmth = Math.round(count(item.warmth));
    return [{
      slot: text(item.slot) as Slot,
      category,
      colors: Array.isArray(item.colors)
        ? item.colors.filter((color): color is GarmentColor => typeof color?.hex === 'string' && typeof color?.share === 'number')
        : [],
      pattern: PATTERNS.includes(pattern) ? pattern : 'solid',
      warmth: (warmth >= 1 && warmth <= 5 ? warmth : 3) as Level,
      path: text(item.path),
      width: count(item.width) || 1,
      height: count(item.height) || 1,
    }];
  });
  return {
    ...personOf(row),
    id: text(row.id),
    date: text(row.date),
    items,
    weather: weather && typeof weather.text === 'string' ? { feelsDay: count(weather.feelsDay), text: weather.text } : null,
    photoPath: text(row.photo_path) || null,
    createdAt: text(row.created_at),
    hearts: count(row.hearts),
    hearted: row.hearted === true,
    comments: count(row.comments),
    mine: row.mine === true,
  };
}

export const FEED_PAGE = 30;

/** Newest first. `before` is the createdAt of the last post already shown. */
export async function fetchFeed(before: string | null = null): Promise<Post[]> {
  return ((await call<Row[]>('feed', { p_before: before, p_limit: FEED_PAGE })) ?? []).map(toPost);
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Null when it is gone, or the caller may not see it. */
export async function fetchPost(id: string): Promise<Post | null> {
  if (!UUID.test(id)) return null;
  const rows = await call<Row[]>('feed', { p_post: id, p_limit: 1 });
  return rows?.[0] ? toPost(rows[0]) : null;
}

export type SharedDay = { postId: string; photoPath: string | null };

/** What the caller shared for a day, or null. */
export async function fetchSharedDay(date: string): Promise<SharedDay | null> {
  const rows = (await call<{ date: string; post_id: string; photo_path: string | null }[]>('my_shared_days')) ?? [];
  const row = rows.find((day) => day.date === date);
  return row ? { postId: row.post_id, photoPath: row.photo_path ?? null } : null;
}

/** Resolves to the post's id, and the files the old version of the day used and this one does not. */
export async function sharePost(post: {
  date: string; items: PostItem[]; weather: PostWeather | null; photoPath: string | null;
}): Promise<{ id: string; stale: string[] }> {
  const result = await call<{ id: string; stale: string[] }>('share_post', {
    p_date: post.date, p_items: post.items, p_weather: post.weather, p_photo_path: post.photoPath,
  });
  return { id: result.id, stale: Array.isArray(result.stale) ? result.stale : [] };
}

/** Resolves to the files the post used. */
export const unsharePost = async (date: string) => (await call<string[]>('unshare_post', { p_date: date })) ?? [];

export async function fetchFriends(): Promise<Friend[]> {
  return ((await call<Row[]>('my_friends')) ?? []).map((row) => ({
    ...personOf(row), state: text(row.state) as Friend['state'], since: text(row.since),
  }));
}

export type Relation = 'friend' | 'sent' | 'received' | 'none';
export type SearchHit = Person & { relation: Relation };
const RELATIONS: Relation[] = ['friend', 'sent', 'received', 'none'];

/** Accounts by username, like the app's friend search (starts at 3 letters). Never wardrobes. */
export async function searchAccounts(query: string): Promise<SearchHit[]> {
  return ((await call<Row[]>('search_accounts', { p_query: query })) ?? []).map((row) => ({
    ...personOf(row), relation: RELATIONS.find((item) => item === row.relation) ?? 'none',
  }));
}

/** Accepts at once when the other side asked already. */
export const requestFriend = async (userId: string): Promise<'sent' | 'friend' | 'unknown'> => {
  const result = await call<string>('request_friend', { p_user: userId });
  return result === 'sent' || result === 'friend' ? result : 'unknown';
};

/** Ends a friendship, or takes back a request. The other side is not told. */
export const removeFriend = (userId: string) => call<void>('remove_friend', { p_user: userId });

export async function fetchActivity(): Promise<Activity[]> {
  const rows = (await call<Row[]>('my_activity', { p_limit: 40 })) ?? [];
  return rows.map((row) => ({
    kind: text(row.kind) as ActivityKind,
    at: text(row.at),
    actor: personOf(row, row.actor),
    others: count(row.others),
    postId: text(row.post_id) || null,
    body: text(row.body) || null,
  }));
}

export const markActivitySeen = () => call<void>('mark_activity_seen');
export const activityUnseen = () => call<number>('activity_unseen');
export const setHeart = (postId: string, on: boolean) => call<number>('set_heart', { p_post: postId, p_on: on });
export const answerRequest = (userId: string, accept: boolean) => call<string>('answer_friend_request', { p_user: userId, p_accept: accept });

export async function fetchComments(postId: string): Promise<Comment[]> {
  return ((await call<Row[]>('post_comments', { p_post: postId })) ?? []).map((row) => ({
    ...personOf(row), id: text(row.id), body: text(row.body), createdAt: text(row.created_at), canDelete: row.can_delete === true,
  }));
}

export const COMMENT_MAX = 500;
export const addComment = (postId: string, body: string) => call<string>('add_comment', { p_post: postId, p_body: body.trim().slice(0, COMMENT_MAX) });
export const deleteComment = (commentId: string) => call<void>('delete_comment', { p_comment: commentId });

/** "Maja and 4 others liked your fit", as the phone says it. */
export function sentenceOf(item: Activity): string {
  const who = nameOf(item.actor);
  switch (item.kind) {
    case 'request': return `${who} wants to be friends`;
    case 'accepted': return `${who} accepted your request`;
    case 'hearts': return item.others === 0 ? `${who} liked your fit` : `${who} and ${item.others} ${item.others === 1 ? 'other' : 'others'} liked your fit`;
    case 'comment': return `${who} commented: ${item.body ?? ''}`;
  }
}
