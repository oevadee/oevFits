-- Activity: what happened to the owner, newest first. Friend requests, accepted requests, hearts
-- grouped per post, and comments. The time it was last opened drives the dot.

alter table public.accounts add column activity_seen_at timestamptz not null default now();

create function public.my_activity(p_limit integer default 60)
returns table (
  kind text, at timestamptz, post_id uuid, post_date date, thumbnail text, actor uuid, username text,
  display_name text, others integer, body text, comment_id uuid
)
language sql stable security definer
set search_path = ''
as $$
  with me as (select auth.uid() as id),
  requests as (
    select 'request'::text as kind, f.created_at as at, null::uuid as post_id, null::date as post_date, null::text as thumbnail,
      a.user_id as actor, a.username, a.display_name, 0 as others, null::text as body, null::uuid as comment_id
    from public.friendships f join public.accounts a on a.user_id = f.requester, me
    where f.addressee = me.id and f.status = 'pending'
  ),
  accepted as (
    select 'accepted', f.accepted_at, null::uuid, null::date, null::text, a.user_id, a.username, a.display_name, 0, null::text, null::uuid
    from public.friendships f join public.accounts a on a.user_id = f.addressee, me
    where f.requester = me.id and f.status = 'accepted' and f.accepted_at > now() - interval '60 days'
  ),
  hearted as (
    select distinct on (h.post_id) h.post_id, h.created_at, h.user_id,
      count(*) over (partition by h.post_id) - 1 as others
    from public.hearts h join public.posts p on p.id = h.post_id, me
    where p.user_id = me.id and h.user_id <> me.id
    order by h.post_id, h.created_at desc
  ),
  hearts as (
    select 'hearts', x.created_at, p.id, p.date, p.items -> 0 ->> 'path', a.user_id, a.username, a.display_name,
      x.others::integer, null::text, null::uuid
    from hearted x join public.posts p on p.id = x.post_id join public.accounts a on a.user_id = x.user_id
  ),
  comments as (
    select 'comment', c.created_at, p.id, p.date, p.items -> 0 ->> 'path', a.user_id, a.username, a.display_name, 0,
      left(split_part(c.body, E'\n', 1), 120), c.id
    from public.comments c join public.posts p on p.id = c.post_id join public.accounts a on a.user_id = c.user_id, me
    where p.user_id = me.id and c.user_id <> me.id
  )
  select * from (
    select * from requests union all select * from accepted union all select * from hearts union all select * from comments
  ) everything
  order by kind = 'request' desc, at desc
  limit least(greatest(coalesce(p_limit, 60), 1), 200);
$$;

-- How much is new since Activity was last opened. Open requests count until they are answered.
create function public.activity_unseen() returns integer
language sql stable security definer
set search_path = ''
as $$
  with me as (
    select a.user_id as id, a.activity_seen_at as seen from public.accounts a where a.user_id = auth.uid()
  )
  select (
    (select count(*) from public.friendships f, me where f.addressee = me.id and f.status = 'pending')
    + (select count(*) from public.friendships f, me where f.requester = me.id and f.status = 'accepted' and f.accepted_at > me.seen)
    + (select count(distinct h.post_id) from public.hearts h join public.posts p on p.id = h.post_id, me
       where p.user_id = me.id and h.user_id <> me.id and h.created_at > me.seen)
    + (select count(*) from public.comments c join public.posts p on p.id = c.post_id, me
       where p.user_id = me.id and c.user_id <> me.id and c.created_at > me.seen)
  )::integer;
$$;

create function public.mark_activity_seen() returns void
language sql security definer
set search_path = ''
as $$
  update public.accounts set activity_seen_at = now() where user_id = auth.uid();
$$;

do $$
declare
  signature text;
begin
  foreach signature in array array['my_activity(integer)', 'activity_unseen()', 'mark_activity_seen()'] loop
    execute format('revoke execute on function public.%s from public, anon', signature);
    execute format('grant execute on function public.%s to authenticated', signature);
  end loop;
end;
$$;
