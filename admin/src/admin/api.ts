import { supabase } from '../supabase';

export type Week = { week: string; count: number };
export type CategoryUse = { category: string; garments: number; users: number };

export type Stats = {
  users: number;
  new_7d: number;
  new_30d: number;
  active_7d: number;
  active_30d: number;
  garments: number;
  days_worn: number;
  ratings: number;
  friendships: number;
  posts: number;
  pending_requests: number;
  signups: Week[];
  active_weekly: Week[];
  categories: CategoryUse[];
};

export type User = {
  user_id: string;
  email: string | null;
  username: string | null;
  display_name: string;
  joined_at: string;
  last_sign_in_at: string | null;
  last_active: string | null;
  garments: number;
  days_worn: number;
  requests: number;
};

export type RequestStatus = 'pending' | 'approved' | 'denied';

export type CategoryRequest = {
  id: string;
  user_id: string;
  username: string | null;
  email: string | null;
  name: string;
  note: string;
  status: RequestStatus;
  created_at: string;
  decided_at: string | null;
  same_name: number;
};

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.code === '42501' ? 'not-admin' : error.message);
  return data as T;
}

export const isAdmin = () => call<boolean>('is_admin');
export const fetchStats = () => call<Stats>('admin_stats');
export const fetchUsers = () => call<User[]>('admin_users');
export const fetchRequests = () => call<CategoryRequest[]>('admin_category_requests');
export const decideRequest = (id: string, status: RequestStatus) =>
  call<void>('admin_decide_category_request', { p_id: id, p_status: status });
