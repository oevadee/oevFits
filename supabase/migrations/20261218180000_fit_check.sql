-- Fit check: outfits that the owner chose to share with friends, with hearts and comments. A post
-- holds copies of the cutouts, so friends never reach the owner's wardrobe or garment photos.

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The day it was worn. One post per day: sharing again replaces it.
  date date not null,
  -- [{ "slot", "category", "colors", "pattern", "warmth", "path", "width", "height" }]. Paths are in
  -- the posts bucket. Nothing names or identifies the garment.
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 12),
  -- { "feelsLike": 12, "summary": "Cloudy" } or null.
  weather jsonb,
  photo_path text,
  created_at timestamptz not null default now(),
  unique (user_id, date)
);
create index posts_feed on public.posts (user_id, created_at desc);

create table public.hearts (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index hearts_user on public.hearts (user_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index comments_post on public.comments (post_id, created_at);
create index comments_user on public.comments (user_id);

-- Read through the functions below. Direct reads see only what the caller may see anyway.
do $$
declare
  name text;
begin
  foreach name in array array['posts', 'hearts', 'comments'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from anon, authenticated', name);
  end loop;
end;
$$;
grant select on public.posts, public.hearts, public.comments to authenticated;

-- The owner and their friends.
create function public.can_see_post(p_post uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.posts p
    where p.id = p_post and (p.user_id = (select auth.uid()) or public.are_friends((select auth.uid()), p.user_id))
  );
$$;

create policy "Owner and friends read" on public.posts for select to authenticated
  using (user_id = (select auth.uid()) or public.are_friends((select auth.uid()), user_id));
create policy "Who sees the post reads" on public.hearts for select to authenticated
  using (public.can_see_post(post_id));
create policy "Who sees the post reads" on public.comments for select to authenticated
  using (public.can_see_post(post_id));

-- Shares the outfit of a day, or replaces what was shared for it. Hearts and comments stay when the
-- same day is shared again. Returns the post's id, and the files the old version used and the new one
-- does not, for the phone to delete.
create function public.share_post(p_date date, p_items jsonb, p_weather jsonb, p_photo_path text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  post uuid;
  item jsonb;
  old_paths text[];
  new_paths text[];
begin
  if me is null then raise exception 'signed out' using errcode = '28000'; end if;
  -- Files only from the caller's own folder.
  for item in select * from jsonb_array_elements(p_items) loop
    if split_part(item ->> 'path', '/', 1) <> me::text then raise exception 'not your file' using errcode = '42501'; end if;
  end loop;
  if p_photo_path is not null and split_part(p_photo_path, '/', 1) <> me::text then
    raise exception 'not your file' using errcode = '42501';
  end if;
  select array(select jsonb_array_elements(p.items) ->> 'path')
    || case when p.photo_path is null then '{}'::text[] else array[p.photo_path] end
  into old_paths
  from public.posts p where p.user_id = me and p.date = p_date
  for update;
  new_paths := array(select jsonb_array_elements(p_items) ->> 'path')
    || case when p_photo_path is null then '{}'::text[] else array[p_photo_path] end;
  insert into public.posts (user_id, date, items, weather, photo_path)
  values (me, p_date, p_items, p_weather, p_photo_path)
  on conflict (user_id, date) do update
    set items = excluded.items, weather = excluded.weather, photo_path = excluded.photo_path
  returning id into post;
  return jsonb_build_object(
    'id', post,
    'stale', to_jsonb(coalesce(array(select unnest(old_paths) except select unnest(new_paths)), '{}'::text[]))
  );
end;
$$;

-- Takes a day's post back, with its hearts and comments. Returns the paths of its files, so that the
-- phone can delete them.
create function public.unshare_post(p_date date) returns text[]
language plpgsql security definer
set search_path = ''
as $$
declare
  paths text[];
begin
  delete from public.posts where user_id = auth.uid() and date = p_date
  returning array(select jsonb_array_elements(items) ->> 'path')
    || case when photo_path is null then '{}'::text[] else array[photo_path] end
  into paths;
  return coalesce(paths, '{}');
end;
$$;

-- The days the caller has shared, newest first.
create function public.my_shared_days() returns table (date date, post_id uuid, photo_path text)
language sql stable security definer
set search_path = ''
as $$
  select p.date, p.id, p.photo_path from public.posts p where p.user_id = auth.uid() order by p.date desc limit 400;
$$;

-- Posts of the caller and their friends, newest first, before `p_before`. With `p_post`, only that one.
create function public.feed(p_before timestamptz default null, p_limit integer default 20, p_post uuid default null)
returns table (
  id uuid, user_id uuid, username text, display_name text, date date, items jsonb, weather jsonb,
  photo_path text, created_at timestamptz, hearts integer, hearted boolean, comments integer, mine boolean
)
language sql stable security definer
set search_path = ''
as $$
  select p.id, p.user_id, a.username, a.display_name, p.date, p.items, p.weather, p.photo_path, p.created_at,
    (select count(*)::integer from public.hearts h where h.post_id = p.id),
    exists (select 1 from public.hearts h where h.post_id = p.id and h.user_id = auth.uid()),
    (select count(*)::integer from public.comments c where c.post_id = p.id),
    p.user_id = auth.uid()
  from public.posts p
  join public.accounts a on a.user_id = p.user_id
  where (p.user_id = auth.uid() or public.are_friends(auth.uid(), p.user_id))
    and (p_post is null or p.id = p_post)
    and (p_before is null or p.created_at < p_before)
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- Hearts a post, or takes the heart back. Returns the new count.
create function public.set_heart(p_post uuid, p_on boolean) returns integer
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.can_see_post(p_post) then raise exception 'no such post' using errcode = '42501'; end if;
  if p_on then
    insert into public.hearts (post_id, user_id) values (p_post, auth.uid()) on conflict do nothing;
  else
    delete from public.hearts where post_id = p_post and user_id = auth.uid();
  end if;
  return (select count(*)::integer from public.hearts where post_id = p_post);
end;
$$;

-- The comments on a post, oldest first, and who wrote them.
create function public.post_comments(p_post uuid)
returns table (id uuid, user_id uuid, username text, display_name text, body text, created_at timestamptz, can_delete boolean)
language sql stable security definer
set search_path = ''
as $$
  select c.id, c.user_id, a.username, a.display_name, c.body, c.created_at,
    c.user_id = auth.uid() or p.user_id = auth.uid()
  from public.comments c
  join public.posts p on p.id = c.post_id
  join public.accounts a on a.user_id = c.user_id
  where c.post_id = p_post and public.can_see_post(p_post)
  order by c.created_at
  limit 500;
$$;

create function public.add_comment(p_post uuid, p_body text) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  comment uuid;
begin
  if not public.can_see_post(p_post) then raise exception 'no such post' using errcode = '42501'; end if;
  insert into public.comments (post_id, user_id, body) values (p_post, auth.uid(), trim(p_body)) returning id into comment;
  return comment;
end;
$$;

-- The writer deletes their own comment, and the post's owner any comment on it.
create function public.delete_comment(p_comment uuid) returns void
language sql security definer
set search_path = ''
as $$
  delete from public.comments c
  using public.posts p
  where c.id = p_comment and p.id = c.post_id and auth.uid() in (c.user_id, p.user_id);
$$;

do $$
declare
  signature text;
begin
  foreach signature in array array[
    'can_see_post(uuid)', 'share_post(date, jsonb, jsonb, text)', 'unshare_post(date)', 'my_shared_days()',
    'feed(timestamptz, integer, uuid)', 'set_heart(uuid, boolean)', 'post_comments(uuid)',
    'add_comment(uuid, text)', 'delete_comment(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', signature);
    execute format('grant execute on function public.%s to authenticated', signature);
  end loop;
end;
$$;

-- Files of posts: <user id>/<file>. The owner writes; the owner and friends read, by signed URL.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('posts', 'posts', false, 2097152, array['image/webp', 'image/png', 'image/jpeg']);

create policy "Owner adds post files" on storage.objects for insert to authenticated
  with check (bucket_id = 'posts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owner deletes post files" on storage.objects for delete to authenticated
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owner and friends read post files" on storage.objects for select to authenticated
  using (
    bucket_id = 'posts'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.are_friends((select auth.uid()), ((storage.foldername(name))[1])::uuid)
    )
  );
