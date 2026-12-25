import { toRequests, type CategoryRequest, type RequestResult } from '@oevfits/core/profile/requests/rules';

import { supabase } from '../supabase';

/** Asks the admin for a category the app doesn't have, like Settings > Categories on the phone. */
export async function requestCategory(name: string): Promise<RequestResult> {
  const { data, error } = await supabase.rpc('request_category', { p_name: name.trim() });
  if (error) throw new Error(error.message);
  return data === 'sent' || data === 'too-many' ? data : 'invalid';
}

/** The owner's own requests, newest first. */
export async function fetchMyRequests(): Promise<CategoryRequest[]> {
  const { data, error } = await supabase.rpc('my_category_requests');
  if (error) throw new Error(error.message);
  return toRequests(data as Record<string, unknown>[] | null);
}
