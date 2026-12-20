import { callCloud } from '@/sync';

export type RequestStatus = 'pending' | 'approved' | 'denied';
export type CategoryRequest = { id: string; name: string; status: RequestStatus; createdAt: string };
export type RequestResult = 'sent' | 'invalid' | 'too-many';

export const NAME_MIN = 2;
export const NAME_MAX = 30;
const STATUSES: readonly RequestStatus[] = ['pending', 'approved', 'denied'];

/** Asks the admin for a category this build doesn't have. */
export async function requestCategory(name: string): Promise<RequestResult> {
  const result = await callCloud<string>('request_category', { p_name: name.trim() });
  return result === 'sent' || result === 'too-many' ? result : 'invalid';
}

/** The owner's own requests, newest first. */
export async function fetchMyRequests(): Promise<CategoryRequest[]> {
  const rows = await callCloud<Record<string, unknown>[]>('my_category_requests');
  return (rows ?? []).flatMap((row) => {
    const status = row.status as RequestStatus;
    if (typeof row.id !== 'string' || typeof row.name !== 'string' || !STATUSES.includes(status)) return [];
    return [{ id: row.id, name: row.name, status, createdAt: String(row.created_at ?? '') }];
  });
}
