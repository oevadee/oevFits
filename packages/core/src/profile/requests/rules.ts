import { CATEGORY_INFO } from '../../wardrobe/categories';
import { CATEGORIES } from '../../wardrobe/types';

/** Category requests without the call to the cloud, so that the phone and the web share them. */
export type RequestStatus = 'pending' | 'approved' | 'denied';
export type CategoryRequest = { id: string; name: string; status: RequestStatus; createdAt: string };
export type RequestResult = 'sent' | 'invalid' | 'too-many';

export const NAME_MIN = 2;
export const NAME_MAX = 30;
const STATUSES: readonly RequestStatus[] = ['pending', 'approved', 'denied'];

export const STATUS_WORDS: Record<RequestStatus, string> = {
  pending: 'Waiting',
  approved: 'Coming in an update',
  denied: 'Not this time',
};

/** The app's own category with that name, so nobody asks for one they already have. */
export function existingCategory(name: string): string | null {
  const wanted = name.trim().toLowerCase();
  const match = CATEGORIES.find((category) => {
    const info = CATEGORY_INFO[category];
    return [info.label, info.plural, category].some((value) => value.toLowerCase() === wanted);
  });
  return match ? CATEGORY_INFO[match].label : null;
}

/** Why a request was not taken. */
export const RESULT_WORDS: Record<Exclude<RequestResult, 'sent'>, string> = {
  'too-many': 'You have five waiting already. Wait for an answer first.',
  invalid: `Use ${NAME_MIN} to ${NAME_MAX} letters.`,
};

/** The rows of `my_category_requests`, without any this build does not understand. */
export function toRequests(rows: readonly Record<string, unknown>[] | null): CategoryRequest[] {
  return (rows ?? []).flatMap((row) => {
    const status = row.status as RequestStatus;
    if (typeof row.id !== 'string' || typeof row.name !== 'string' || !STATUSES.includes(status)) return [];
    return [{ id: row.id, name: row.name, status, createdAt: String(row.created_at ?? '') }];
  });
}
