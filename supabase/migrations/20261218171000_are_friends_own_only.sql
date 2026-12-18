-- are_friends answers only about the caller, so that nobody can test two strangers for friendship.
create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select (select auth.uid()) in (a, b) and exists (
    select 1 from public.friendships
    where status = 'accepted'
      and least(requester, addressee) = least(a, b)
      and greatest(requester, addressee) = greatest(a, b)
  );
$$;
