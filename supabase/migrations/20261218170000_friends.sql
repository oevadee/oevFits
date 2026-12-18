-- Friends. Every account that wants friends claims a unique username, and a friendship needs both
-- sides: one asks, the other accepts. Nobody can list the accounts or read anybody's row directly:
-- everything goes through the functions below, which return only a username and a display name.

create table public.accounts (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- Lowercase, 3 to 20 of a-z, 0-9, _ and .
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  -- A copy of profiles.display_name, kept by a trigger, so that friends see the name the owner chose.
  display_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index accounts_display_name on public.accounts (lower(display_name) text_pattern_ops);

alter table public.accounts enable row level security;
revoke all on public.accounts from anon, authenticated;
grant select on public.accounts to authenticated;
create policy "Owner reads" on public.accounts for select to authenticated
  using ((select auth.uid()) = user_id);

create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null references auth.users (id) on delete cascade,
  addressee uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  check (requester <> addressee)
);
-- One friendship per pair, whoever asked.
create unique index friendships_pair on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index friendships_addressee on public.friendships (addressee);
create index friendships_requester on public.friendships (requester);

alter table public.friendships enable row level security;
revoke all on public.friendships from anon, authenticated;
grant select on public.friendships to authenticated;
create policy "Both sides read" on public.friendships for select to authenticated
  using ((select auth.uid()) in (requester, addressee));

-- True when the two are friends. For the policies of what friends share.
create function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and least(requester, addressee) = least(a, b)
      and greatest(requester, addressee) = greatest(a, b)
  );
$$;
revoke execute on function public.are_friends(uuid, uuid) from public, anon;
grant execute on function public.are_friends(uuid, uuid) to authenticated;

-- Keeps the display name of the account in step with the profile.
create function public.copy_display_name() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.accounts set display_name = new.display_name, updated_at = now()
  where user_id = new.user_id and display_name is distinct from new.display_name;
  return new;
end;
$$;
revoke execute on function public.copy_display_name() from public, anon, authenticated;
create trigger copy_display_name after insert or update of display_name on public.profiles
  for each row execute function public.copy_display_name();

-- The caller's own account, or nothing before they chose a username.
create function public.my_account() returns table (username text, display_name text)
language sql stable security definer
set search_path = ''
as $$
  select a.username, a.display_name from public.accounts a where a.user_id = auth.uid();
$$;

-- 'ok', 'taken' or 'invalid'. Claims a new username, or changes the one the caller has.
create function public.claim_username(p_username text) returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  wanted text := lower(trim(coalesce(p_username, '')));
begin
  if me is null then raise exception 'signed out' using errcode = '28000'; end if;
  if wanted !~ '^[a-z0-9_.]{3,20}$' then return 'invalid'; end if;
  if exists (select 1 from public.accounts where username = wanted and user_id <> me) then return 'taken'; end if;
  insert into public.accounts (user_id, username, display_name)
  values (me, wanted, coalesce((select p.display_name from public.profiles p where p.user_id = me and p.id = 'me'), ''))
  on conflict (user_id) do update set username = excluded.username, updated_at = now();
  return 'ok';
exception when unique_violation then
  return 'taken';
end;
$$;

-- Up to 10 accounts whose username or name starts with what was typed, from 3 letters on. Only the
-- username, the name and how the caller stands with them, so that nobody can read more than that.
create function public.search_accounts(p_query text)
returns table (user_id uuid, username text, display_name text, relation text)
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
      end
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

-- The caller's friends and open requests, both ways.
create function public.my_friends()
returns table (user_id uuid, username text, display_name text, state text, since timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select a.user_id, a.username, a.display_name,
    case when f.status = 'accepted' then 'friend' when f.requester = auth.uid() then 'sent' else 'received' end,
    coalesce(f.accepted_at, f.created_at)
  from public.friendships f
  join public.accounts a
    on a.user_id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where auth.uid() in (f.requester, f.addressee)
  order by coalesce(f.accepted_at, f.created_at) desc;
$$;

-- Asks to be friends. When the other side asked already, this accepts. 'sent', 'friend' or 'unknown'.
create function public.request_friend(p_user uuid) returns text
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
    insert into public.friendships (requester, addressee) values (me, p_user) on conflict do nothing;
    return 'sent';
  end if;
  if existing.status = 'accepted' then return 'friend'; end if;
  if existing.requester = me then return 'sent'; end if;
  update public.friendships set status = 'accepted', accepted_at = now() where id = existing.id;
  return 'friend';
end;
$$;

-- Accepts or declines a request that the caller received. A declined request is gone, so the other
-- side may ask again later. 'friend', 'declined' or 'unknown'.
create function public.answer_friend_request(p_user uuid, p_accept boolean) returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'signed out' using errcode = '28000'; end if;
  if p_accept then
    update public.friendships set status = 'accepted', accepted_at = now()
    where requester = p_user and addressee = me and status = 'pending';
    if found then return 'friend'; end if;
  else
    delete from public.friendships where requester = p_user and addressee = me and status = 'pending';
    if found then return 'declined'; end if;
  end if;
  return 'unknown';
end;
$$;

-- Ends a friendship, or takes back a request, whoever asked.
create function public.remove_friend(p_user uuid) returns void
language sql security definer
set search_path = ''
as $$
  delete from public.friendships
  where least(requester, addressee) = least(auth.uid(), p_user)
    and greatest(requester, addressee) = greatest(auth.uid(), p_user);
$$;

do $$
declare
  signature text;
begin
  foreach signature in array array[
    'my_account()', 'claim_username(text)', 'search_accounts(text)', 'my_friends()',
    'request_friend(uuid)', 'answer_friend_request(uuid, boolean)', 'remove_friend(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', signature);
    execute format('grant execute on function public.%s to authenticated', signature);
  end loop;
end;
$$;
