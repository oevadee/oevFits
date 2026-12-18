-- Hardening of what callers send. share_post accepts only files laid out the way the app writes them,
-- and bounds what a post holds. request_friend and add_comment cap how much one account can ask or say.

-- The layout of a post's files, after the owner's id: <YYYY-MM-DD>-<createId>/<n>.webp for a cutout and
-- <YYYY-MM-DD>-<createId>/photo.jpg for the photo. createId is base 36 time, a dash, 10 base 36 letters.
create or replace function public.is_post_file(p_path text, p_owner uuid, p_file text) returns boolean
language sql immutable
set search_path = ''
as $$
  select p_path is not null and p_owner is not null
    and length(p_path) <= 120
    and split_part(p_path, '/', 1) = p_owner::text
    and substr(p_path, length(p_owner::text) + 2)
      ~ ('^[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9a-z]{1,16}-[0-9a-z]{10}/' || p_file || '$');
$$;
revoke execute on function public.is_post_file(text, uuid, text) from public, anon, authenticated;

-- Shares the outfit of a day, or replaces what was shared for it. Hearts and comments stay when the
-- same day is shared again. Returns the post's id, and the files the old version used and the new one
-- does not, for the phone to delete.
create or replace function public.share_post(p_date date, p_items jsonb, p_weather jsonb, p_photo_path text)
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
  if p_date is null or p_items is null or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) not between 1 and 12
    -- A garment holds a few short fields and up to 3 colours: well under 1 KB.
    or octet_length(p_items::text) > 12 * 1024
  then
    raise exception 'bad post' using errcode = '22023';
  end if;
  -- { "feelsDay": 12, "text": "..." }, or nothing.
  if p_weather is not null and (jsonb_typeof(p_weather) not in ('object', 'null') or octet_length(p_weather::text) > 512) then
    raise exception 'bad post' using errcode = '22023';
  end if;
  -- Files only from the caller's own folder, as the app names them.
  for item in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(item) <> 'object' or octet_length(item::text) > 1024 then
      raise exception 'bad post' using errcode = '22023';
    end if;
    if jsonb_typeof(item -> 'path') is distinct from 'string'
      or not public.is_post_file(item ->> 'path', me, '[0-9]{1,2}\.webp')
    then
      raise exception 'not your file' using errcode = '42501';
    end if;
  end loop;
  if p_photo_path is not null and not public.is_post_file(p_photo_path, me, 'photo\.jpg') then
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

-- Asks to be friends. When the other side asked already, this accepts. 'sent', 'friend' or 'unknown'.
-- At most 100 open requests sent at a time.
create or replace function public.request_friend(p_user uuid) returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  existing public.friendships;
begin
  if me is null then raise exception 'signed out' using errcode = '28000'; end if;
  if p_user is null or p_user = me
    or not exists (select 1 from public.accounts where user_id = p_user)
    or not exists (select 1 from public.accounts where user_id = me)
  then
    return 'unknown';
  end if;
  select * into existing from public.friendships
  where least(requester, addressee) = least(me, p_user) and greatest(requester, addressee) = greatest(me, p_user)
  for update;
  if existing.id is null then
    -- One request at a time per caller, so that two at once cannot both pass the count.
    perform pg_advisory_xact_lock(hashtextextended('request_friend:' || me::text, 0));
    if (select count(*) from public.friendships where requester = me and status = 'pending') >= 100 then
      raise exception 'too many requests' using errcode = '54000';
    end if;
    insert into public.friendships (requester, addressee) values (me, p_user) on conflict do nothing;
    return 'sent';
  end if;
  if existing.status = 'accepted' then return 'friend'; end if;
  if existing.requester = me then return 'sent'; end if;
  update public.friendships set status = 'accepted', accepted_at = now() where id = existing.id;
  return 'friend';
end;
$$;

-- The body is 1 to 500 letters by the table's check. At most 100 comments per person on a post.
create or replace function public.add_comment(p_post uuid, p_body text) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  comment uuid;
begin
  if not public.can_see_post(p_post) then raise exception 'no such post' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('add_comment:' || me::text || ':' || p_post::text, 0));
  if (select count(*) from public.comments where post_id = p_post and user_id = me) >= 100 then
    raise exception 'too many comments' using errcode = '54000';
  end if;
  insert into public.comments (post_id, user_id, body) values (p_post, me, trim(p_body)) returning id into comment;
  return comment;
end;
$$;

-- create or replace keeps the grants; stated again so that this file alone says who may call them.
do $$
declare
  signature text;
begin
  foreach signature in array array['share_post(date, jsonb, jsonb, text)', 'request_friend(uuid)', 'add_comment(uuid, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', signature);
    execute format('grant execute on function public.%s to authenticated', signature);
  end loop;
end;
$$;
