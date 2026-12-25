import { toRequests, type CategoryRequest, type RequestResult } from '@oevfits/core/profile/requests/rules';

import { callCloud } from '@/sync';


/** Asks the admin for a category this build doesn't have. */
export async function requestCategory(name: string): Promise<RequestResult> {
  const result = await callCloud<string>('request_category', { p_name: name.trim() });
  return result === 'sent' || result === 'too-many' ? result : 'invalid';
}

/** The owner's own requests, newest first. */
export async function fetchMyRequests(): Promise<CategoryRequest[]> {
  return toRequests(await callCloud<Record<string, unknown>[]>('my_category_requests'));
}
