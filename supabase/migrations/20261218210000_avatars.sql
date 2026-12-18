-- Profile pictures. One small square photo per account, in the public avatars bucket at
-- <user id>/<random>.jpg. The random name is new for every picture, so phones never show an old one
-- from their cache. Only the owner writes their folder. Anybody who learns a path can see the
-- picture, as with profile pictures in most apps; the functions below hand paths out only next to
-- the username they already show.

alter table public.accounts add column avatar_path text
  check (avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{8,64}\.jpg$');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg']);

create policy "Owner adds avatars" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owner reads own avatars" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owner deletes avatars" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Sets the caller's picture to a file they uploaded, or clears it with null. Returns the path it
-- replaced, so that the app can delete that file. Raises when the caller has no username yet.
create function public.set_avatar(p_path text) returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  old text;
begin
  if me is null then raise exception 'signed out' using errcode = '28000'; end if;
  if p_path is not null and (
    split_part(p_path, '/', 1) <> me::text
    or p_path !~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{8,64}\.jpg$'
    or not exists (select 1 from storage.objects o where o.bucket_id = 'avatars' and o.name = p_path)
  ) then
    raise exception 'not an avatar of the caller' using errcode = '22023';
  end if;
  select a.avatar_path into old from public.accounts a where a.user_id = me for update;
  if not found then raise exception 'no username' using errcode = 'P0002'; end if;
  update public.accounts set avatar_path = p_path, updated_at = now() where user_id = me;
  return case when old is distinct from p_path then old end;
end;
$$;

-- The functions that name people now also give their picture. The columns change, so they are made again.
drop function public.my_account();
create function public.my_account() returns table (username text, display_name text, avatar_path text)
language sql stable security definer
set search_path = ''
as $$
  select a.username, a.display_name, a.avatar_path from public.accounts a where a.user_id = auth.uid();
$$;

drop function public.search_accounts(text);
create function public.search_accounts(p_query text)
returns table (user_id uuid, username text, display_name text, relation text, avatar_path text)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  typed text := lower(trim(coalesce(p_query, '')));
  pattern text;
begin
  if me is null or length(typed) < 3 then return; end if;
  typed := ltrim(typed, '@');
  if length(typed) < 3 then return; end if;
  pattern := replace(replace(replace(typed, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
    select a.user_id, a.username, a.display_name,
      case
        when f.status = 'accepted' then 'friend'
        when f.requester = me then 'sent'
        when f.addressee = me then 'received'
        else 'none'
      end,
      a.avatar_path
    from public.accounts a
    left join public.friendships f
      on least(f.requester, f.addressee) = least(me, a.user_id)
      and greatest(f.requester, f.addressee) = greatest(me, a.user_id)
    where a.user_id <> me
      and (a.username like pattern or lower(a.display_name) like pattern)
    order by (a.username like pattern) desc, a.username
    limit 10;
end;
$$;

drop function public.my_friends();
create function public.my_friends()
returns table (user_id uuid, username text, display_name text, state text, since timestamptz, avatar_path text)
language sql stable security definer
set search_path = ''
as $$
  select a.user_id, a.username, a.display_name,
    case when f.status = 'accepted' then 'friend' when f.requester = auth.uid() then 'sent' else 'received' end,
    coalesce(f.accepted_at, f.created_at),
    a.avatar_path
  from public.friendships f
  join public.accounts a
    on a.user_id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where auth.uid() in (f.requester, f.addressee)
  order by coalesce(f.accepted_at, f.created_at) desc;
$$;

drop function public.feed(timestamptz, integer, uuid);
create function public.feed(p_before timestamptz default null, p_limit integer default 20, p_post uuid default null)
returns table (
  id uuid, user_id uuid, username text, display_name text, date date, items jsonb, weather jsonb,
  photo_path text, created_at timestamptz, hearts integer, hearted boolean, comments integer, mine boolean,
  avatar_path text
)
language sql stable security definer
set search_path = ''
as $$
  select p.id, p.user_id, a.username, a.display_name, p.date, p.items, p.weather, p.photo_path, p.created_at,
    (select count(*)::integer from public.hearts h where h.post_id = p.id),
    exists (select 1 from public.hearts h where h.post_id = p.id and h.user_id = auth.uid()),
    (select count(*)::integer from public.comments c where c.post_id = p.id),
    p.user_id = auth.uid(),
    a.avatar_path
  from public.posts p
  join public.accounts a on a.user_id = p.user_id
  where (p.user_id = auth.uid() or public.are_friends(auth.uid(), p.user_id))
    and (p_post is null or p.id = p_post)
    and (p_before is null or p.created_at < p_before)
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

drop function public.post_comments(uuid);
create function public.post_comments(p_post uuid)
returns table (
  id uuid, user_id uuid, username text, display_name text, body text, created_at timestamptz, can_delete boolean,
  avatar_path text
)
language sql stable security definer
set search_path = ''
as $$
  select c.id, c.user_id, a.username, a.display_name, c.body, c.created_at,
    c.user_id = auth.uid() or p.user_id = auth.uid(),
    a.avatar_path
  from public.comments c
  join public.posts p on p.id = c.post_id
  join public.accounts a on a.user_id = c.user_id
  where c.post_id = p_post and public.can_see_post(p_post)
  order by c.created_at
  limit 500;
$$;

drop function public.my_activity(integer);
create function public.my_activity(p_limit integer default 60)
returns table (
  kind text, at timestamptz, post_id uuid, post_date date, thumbnail text, actor uuid, username text,
  display_name text, others integer, body text, comment_id uuid, avatar_path text
)
language sql stable security definer
set search_path = ''
as $$
  with me as (select auth.uid() as id),
  requests as (
    select 'request'::text as kind, f.created_at as at, null::uuid as post_id, null::date as post_date, null::text as thumbnail,
      a.user_id as actor, a.username, a.display_name, 0 as others, null::text as body, null::uuid as comment_id,
      a.avatar_path
    from public.friendships f join public.accounts a on a.user_id = f.requester, me
    where f.addressee = me.id and f.status = 'pending'
  ),
  accepted as (
    select 'accepted', f.accepted_at, null::uuid, null::date, null::text, a.user_id, a.username, a.display_name, 0, null::text, null::uuid,
      a.avatar_path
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
      x.others::integer, null::text, null::uuid, a.avatar_path
    from hearted x join public.posts p on p.id = x.post_id join public.accounts a on a.user_id = x.user_id
  ),
  comments as (
    select 'comment', c.created_at, p.id, p.date, p.items -> 0 ->> 'path', a.user_id, a.username, a.display_name, 0,
      left(split_part(c.body, E'\n', 1), 120), c.id, a.avatar_path
    from public.comments c join public.posts p on p.id = c.post_id join public.accounts a on a.user_id = c.user_id, me
    where p.user_id = me.id and c.user_id <> me.id
  )
  select * from (
    select * from requests union all select * from accepted union all select * from hearts union all select * from comments
  ) everything
  order by kind = 'request' desc, at desc
  limit least(greatest(coalesce(p_limit, 60), 1), 200);
$$;

do $$
declare
  signature text;
begin
  foreach signature in array array[
    'set_avatar(text)', 'my_account()', 'search_accounts(text)', 'my_friends()',
    'feed(timestamptz, integer, uuid)', 'post_comments(uuid)', 'my_activity(integer)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', signature);
    execute format('grant execute on function public.%s to authenticated', signature);
  end loop;
end;
$$;
