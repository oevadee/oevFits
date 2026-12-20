-- The app asks for a category, and lists its own requests, through these two calls.
revoke insert on public.category_requests from authenticated;
drop policy "Owner asks" on public.category_requests;

-- 'sent', 'invalid' (too short or too long) or 'too-many' (five already waiting).
create function public.request_category(p_name text, p_note text default '')
returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  clean text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  note text := left(trim(coalesce(p_note, '')), 200);
begin
  if me is null then raise exception 'signed out' using errcode = '42501'; end if;
  if length(clean) not between 2 and 30 then return 'invalid'; end if;
  -- One at a time per person, so two taps can't both slip under the limit.
  perform pg_advisory_xact_lock(hashtext('category_requests:' || me::text));
  if (select count(*) from public.category_requests where user_id = me and status = 'pending') >= 5 then
    return 'too-many';
  end if;
  insert into public.category_requests (user_id, name, note) values (me, clean, note);
  return 'sent';
end;
$$;

create function public.my_category_requests()
returns table (id uuid, name text, status text, created_at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select r.id, r.name, r.status, r.created_at from public.category_requests r
  where r.user_id = (select auth.uid())
  order by r.created_at desc
  limit 20;
$$;

revoke execute on function public.request_category(text, text) from public, anon;
revoke execute on function public.my_category_requests() from public, anon;
grant execute on function public.request_category(text, text) to authenticated;
grant execute on function public.my_category_requests() to authenticated;
