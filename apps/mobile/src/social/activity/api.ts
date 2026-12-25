import { callCloud } from '@/sync';

import type { Person } from '../friends/api';

export type ActivityKind = 'request' | 'accepted' | 'hearts' | 'comment';

/** Something that happened to the owner. Hearts come one row per post. */
export type ActivityItem = {
  kind: ActivityKind;
  at: string;
  /** The latest one, for hearts. */
  actor: Person;
  /** Hearts by others besides `actor`. */
  others: number;
  post: { id: string; date: string; thumbnail: string | null } | null;
  /** The first line of a comment. */
  body: string | null;
  commentId: string | null;
};

type Row = Record<string, unknown>;
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const KINDS: readonly ActivityKind[] = ['request', 'accepted', 'hearts', 'comment'];

export async function fetchActivity(): Promise<ActivityItem[]> {
  const rows = await callCloud<Row[]>('my_activity', { p_limit: 80 });
  return (rows ?? []).flatMap((row): ActivityItem[] => {
    const kind = text(row.kind) as ActivityKind;
    if (!KINDS.includes(kind)) return [];
    const postId = text(row.post_id);
    return [{
      kind,
      at: text(row.at),
      actor: {
        userId: text(row.actor),
        username: text(row.username),
        displayName: text(row.display_name),
        avatarPath: text(row.avatar_path) || null,
      },
      others: typeof row.others === 'number' ? row.others : 0,
      post: postId ? { id: postId, date: text(row.post_date), thumbnail: text(row.thumbnail) || null } : null,
      body: text(row.body) || null,
      commentId: text(row.comment_id) || null,
    }];
  });
}

export const fetchUnseen = async (): Promise<number> => (await callCloud<number>('activity_unseen')) ?? 0;

export const markSeen = (): Promise<void> => callCloud<void>('mark_activity_seen');
