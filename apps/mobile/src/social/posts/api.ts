import { CATEGORIES, PATTERNS, type Category, type GarmentColor, type Level, type Pattern, type Slot } from '@oevfits/core/wardrobe/types';

import { callCloud } from '@/sync';

/**
 * One garment of a shared outfit: a copy of its cutout, and what Steal the look needs to match it.
 * Nothing names it or leads back to the wardrobe.
 */
export type PostItem = {
  slot: Slot;
  category: Category;
  colors: GarmentColor[];
  pattern: Pattern;
  warmth: Level;
  /** In the posts bucket, with the owner's id first. */
  path: string;
  /** Of the cutout copy, in px. */
  width: number;
  height: number;
};

export type PostWeather = { feelsDay: number; text: string };

export type Post = {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  /** YYYY-MM-DD, the day it was worn. */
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

export type Comment = {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  body: string;
  createdAt: string;
  canDelete: boolean;
};

type Row = Record<string, unknown>;
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

function toItem(value: unknown): PostItem | null {
  if (typeof value !== 'object' || value === null) return null;
  const row = value as Row;
  const category = text(row.category) as Category;
  if (!CATEGORIES.includes(category) || !text(row.path)) return null;
  const pattern = text(row.pattern) as Pattern;
  const warmth = count(row.warmth);
  return {
    slot: text(row.slot) as Slot,
    category,
    colors: Array.isArray(row.colors)
      ? row.colors.filter((color): color is GarmentColor => typeof color?.hex === 'string' && typeof color?.share === 'number')
      : [],
    pattern: PATTERNS.includes(pattern) ? pattern : 'solid',
    warmth: (warmth >= 1 && warmth <= 5 ? Math.round(warmth) : 3) as Level,
    path: text(row.path),
    width: Math.max(1, count(row.width)),
    height: Math.max(1, count(row.height)),
  };
}

function toPost(row: Row): Post {
  const weather = typeof row.weather === 'object' ? (row.weather as Row | null) : null;
  return {
    id: text(row.id),
    userId: text(row.user_id),
    username: text(row.username),
    displayName: text(row.display_name),
    avatarPath: text(row.avatar_path) || null,
    date: text(row.date),
    items: (Array.isArray(row.items) ? row.items : []).map(toItem).filter((item): item is PostItem => item !== null),
    weather: weather && typeof weather.text === 'string' ? { feelsDay: count(weather.feelsDay), text: weather.text } : null,
    photoPath: text(row.photo_path) || null,
    createdAt: text(row.created_at),
    hearts: count(row.hearts),
    hearted: row.hearted === true,
    comments: count(row.comments),
    mine: row.mine === true,
  };
}

/**
 * A post as kept on the phone, which an older version of the app may have written: null when it is
 * not one. Goes through the same checks as an answer of the cloud.
 */
export function storedPost(value: unknown): Post | null {
  if (typeof value !== 'object' || value === null) return null;
  const post = value as Row;
  const checked = toPost({
    id: post.id, user_id: post.userId, username: post.username, display_name: post.displayName, avatar_path: post.avatarPath, date: post.date,
    items: post.items, weather: post.weather, photo_path: post.photoPath, created_at: post.createdAt,
    hearts: post.hearts, hearted: post.hearted, comments: post.comments, mine: post.mine,
  });
  return checked.id ? checked : null;
}

export const PAGE = 20;

/** Newest first. `before` is the createdAt of the last post already shown. */
export async function fetchFeed(before: string | null = null): Promise<Post[]> {
  const rows = await callCloud<Row[]>('feed', { p_before: before, p_limit: PAGE });
  return (rows ?? []).map(toPost);
}

/** Null when it is gone, or the caller may not see it. */
export async function fetchPost(id: string): Promise<Post | null> {
  const rows = await callCloud<Row[]>('feed', { p_post: id, p_limit: 1 });
  return rows?.[0] ? toPost(rows[0]) : null;
}

export type SharedDay = { postId: string; photoPath: string | null };

/** Shared days of the owner, by date. */
export async function fetchSharedDays(): Promise<Map<string, SharedDay>> {
  const rows = await callCloud<{ date: string; post_id: string; photo_path: string | null }[]>('my_shared_days');
  return new Map((rows ?? []).map(({ date, post_id, photo_path }) => [date, { postId: post_id, photoPath: photo_path ?? null }]));
}

/** Resolves to the post's id and the files that the old version of the day used and this one does not. */
export async function sharePost(post: {
  date: string; items: PostItem[]; weather: PostWeather | null; photoPath: string | null;
}): Promise<{ id: string; stale: string[] }> {
  const result = await callCloud<{ id: string; stale: string[] }>('share_post', {
    p_date: post.date, p_items: post.items, p_weather: post.weather, p_photo_path: post.photoPath,
  });
  return { id: result.id, stale: Array.isArray(result.stale) ? result.stale : [] };
}

/** Resolves to the files the post used. */
export async function unsharePost(date: string): Promise<string[]> {
  return (await callCloud<string[]>('unshare_post', { p_date: date })) ?? [];
}

/** Resolves to the new number of hearts. */
export const setHeart = (postId: string, on: boolean): Promise<number> =>
  callCloud<number>('set_heart', { p_post: postId, p_on: on });

export async function fetchComments(postId: string): Promise<Comment[]> {
  const rows = await callCloud<Row[]>('post_comments', { p_post: postId });
  return (rows ?? []).map((row) => ({
    id: text(row.id),
    userId: text(row.user_id),
    username: text(row.username),
    displayName: text(row.display_name),
    avatarPath: text(row.avatar_path) || null,
    body: text(row.body),
    createdAt: text(row.created_at),
    canDelete: row.can_delete === true,
  }));
}

export const COMMENT_MAX = 500;

export async function addComment(postId: string, body: string): Promise<void> {
  await callCloud<string>('add_comment', { p_post: postId, p_body: body.trim().slice(0, COMMENT_MAX) });
}

export async function deleteComment(commentId: string): Promise<void> {
  await callCloud<void>('delete_comment', { p_comment: commentId });
}
