-- The admin panel: a web page only admins can use. It sees who has an account, totals across
-- everyone, and the category requests. It never reads anyone's clothes, outfits, photos or posts:
-- every function below returns counts or account details, nothing else.

-- Who is an admin. Nobody reads this table directly; is_admin() asks it. Rows are added by hand.
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create function public.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- A category someone wishes the app had. The owner adds and reads their own; an admin decides.
create table public.category_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 30),
  note text not null default '' check (length(note) <= 200),
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index on public.category_requests (user_id, created_at desc);
create index on public.category_requests (status, created_at desc);
alter table public.category_requests enable row level security;
revoke all on public.category_requests from anon, authenticated;
grant select on public.category_requests to authenticated;
grant insert (name, note) on public.category_requests to authenticated;
create policy "Owner reads" on public.category_requests for select to authenticated
  using ((select auth.uid()) = user_id);
-- At most five waiting at once, so one account can't flood the list.
create policy "Owner asks" on public.category_requests for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (select count(*) from public.category_requests r
         where r.user_id = (select auth.uid()) and r.status = 'pending') < 5
  );

-- Everyone with an account. Counts only: what they own is theirs.
create function public.admin_users()
returns table (
  user_id uuid, email text, username text, display_name text, joined_at timestamptz,
  last_sign_in_at timestamptz, last_active date, garments integer, days_worn integer, requests integer
)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not an admin' using errcode = '42501'; end if;
  return query
    select u.id, u.email::text, a.username, coalesce(nullif(a.display_name, ''), p.display_name, ''),
      u.created_at, u.last_sign_in_at,
      (select max(w.date) from public.wears w where w.user_id = u.id and w.deleted_at is null),
      (select count(*)::integer from public.garments g where g.user_id = u.id and g.deleted_at is null),
      (select count(distinct w.date)::integer from public.wears w where w.user_id = u.id and w.deleted_at is null),
      (select count(*)::integer from public.category_requests r where r.user_id = u.id)
    from auth.users u
    left join public.accounts a on a.user_id = u.id
    left join public.profiles p on p.user_id = u.id and p.id = 'me'
    order by u.created_at desc;
end;
$$;

-- Totals across everyone, as one JSON object.
create function public.admin_stats()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then raise exception 'not an admin' using errcode = '42501'; end if;
  select jsonb_build_object(
    'users', (select count(*) from auth.users),
    'new_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'new_30d', (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'active_7d', (select count(distinct user_id) from public.wears
                  where deleted_at is null and date > current_date - 7),
    'active_30d', (select count(distinct user_id) from public.wears
                   where deleted_at is null and date > current_date - 30),
    'garments', (select count(*) from public.garments where deleted_at is null),
    'days_worn', (select count(*) from (select distinct user_id, date from public.wears where deleted_at is null) d),
    'ratings', (select count(*) from public.ratings where deleted_at is null),
    'friendships', (select count(*) from public.friendships where status = 'accepted'),
    'posts', (select count(*) from public.posts),
    'pending_requests', (select count(*) from public.category_requests where status = 'pending'),
    'signups', coalesce((
      select jsonb_agg(jsonb_build_object('week', week, 'count', n) order by week)
      from (
        select gs::date as week,
          (select count(*) from auth.users u
           where u.created_at >= gs and u.created_at < gs + interval '7 days') as n
        from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '7 days') gs
      ) s
    ), '[]'),
    'active_weekly', coalesce((
      select jsonb_agg(jsonb_build_object('week', week, 'count', n) order by week)
      from (
        select gs::date as week,
          (select count(distinct w.user_id) from public.wears w
           where w.deleted_at is null and w.date >= gs::date and w.date < (gs + interval '7 days')::date) as n
        from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '7 days') gs
      ) s
    ), '[]'),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('category', category, 'garments', n, 'users', people) order by n desc)
      from (
        select category, count(*) as n, count(distinct user_id) as people
        from public.garments where deleted_at is null group by category
      ) c
    ), '[]')
  ) into result;
  return result;
end;
$$;

-- Every request, newest first, with who asked and how many asked for the same name.
create function public.admin_category_requests()
returns table (
  id uuid, user_id uuid, username text, email text, name text, note text, status text,
  created_at timestamptz, decided_at timestamptz, same_name integer
)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not an admin' using errcode = '42501'; end if;
  return query
    select r.id, r.user_id, a.username, u.email::text, r.name, r.note, r.status, r.created_at, r.decided_at,
      (select count(*)::integer from public.category_requests o where lower(trim(o.name)) = lower(trim(r.name)))
    from public.category_requests r
    join auth.users u on u.id = r.user_id
    left join public.accounts a on a.user_id = r.user_id
    order by (r.status = 'pending') desc, r.created_at desc;
end;
$$;

create function public.admin_decide_category_request(p_id uuid, p_status text)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not an admin' using errcode = '42501'; end if;
  if p_status not in ('pending', 'approved', 'denied') then raise exception 'bad status' using errcode = '22023'; end if;
  update public.category_requests
    set status = p_status, decided_at = case when p_status = 'pending' then null else now() end
    where id = p_id;
end;
$$;

revoke execute on function public.admin_users() from public, anon;
revoke execute on function public.admin_stats() from public, anon;
revoke execute on function public.admin_category_requests() from public, anon;
revoke execute on function public.admin_decide_category_request(uuid, text) from public, anon;
grant execute on function public.admin_users() to authenticated;
grant execute on function public.admin_stats() to authenticated;
grant execute on function public.admin_category_requests() to authenticated;
grant execute on function public.admin_decide_category_request(uuid, text) to authenticated;
