-- A copy of the phone's data. The phone is the source of truth and pushes its rows here.
-- Times are the phone's own, in ms. rev grows with every accepted change, so that a phone can ask
-- for "everything after rev N". Deleted rows stay, marked by deleted_at.

create sequence public.sync_rev;

create table public.garments (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id <> ''),
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  name text not null,
  category text not null,
  seasons jsonb not null,
  warmth smallint not null check (warmth between 1 and 5),
  pattern text not null,
  colors jsonb not null,
  rain_ok boolean not null,
  status text not null,
  note text not null,
  rev bigint not null default 0,
  primary key (user_id, id)
);

create table public.garment_photos (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id <> ''),
  garment_id text not null,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  -- The same relative paths as on the phone. In storage they come after the user's id.
  cutout_path text not null,
  thumbnail_path text not null,
  original_path text not null,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  rev bigint not null default 0,
  primary key (user_id, id)
);

create table public.outfits (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id <> ''),
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  date date not null,
  position integer not null,
  outcome text not null check (outcome in ('shown', 'chosen', 'rejected')),
  score double precision not null,
  breakdown jsonb not null,
  rare boolean not null,
  -- [{ "slot": "base", "garmentId": "..." }]. The clothes of an outfit never change.
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  rev bigint not null default 0,
  primary key (user_id, id)
);

create table public.wears (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id <> ''),
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  date date not null,
  outfit_id text not null,
  weather jsonb,
  rev bigint not null default 0,
  primary key (user_id, id)
);

create table public.ratings (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id <> ''),
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  wear_id text not null,
  look smallint not null check (look between 1 and 5),
  feel smallint not null check (feel between 1 and 5),
  comfort smallint not null check (comfort between 1 and 5),
  warmth text not null check (warmth in ('cold', 'right', 'hot')),
  note text not null,
  rev bigint not null default 0,
  primary key (user_id, id)
);

-- Keeps the newest version of a row whatever the order of arrival. Sending the same version again
-- changes nothing, so a phone can repeat an upload that it is not sure about.
create function public.accept_newer() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
    and greatest(new.updated_at, coalesce(new.deleted_at, 0))
      <= greatest(old.updated_at, coalesce(old.deleted_at, 0))
  then
    return null;
  end if;
  new.rev := nextval('public.sync_rev');
  return new;
end;
$$;
revoke execute on function public.accept_newer() from public, anon, authenticated;
grant usage on sequence public.sync_rev to authenticated;

-- The same for every table: only the owner, only signed in, and no real deletes.
do $$
declare
  name text;
begin
  foreach name in array array['garments', 'garment_photos', 'outfits', 'wears', 'ratings'] loop
    execute format('create trigger accept_newer before insert or update on public.%I
      for each row execute function public.accept_newer()', name);
    execute format('create index on public.%I (user_id, rev)', name);
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from anon, authenticated', name);
    execute format('grant select, insert, update on public.%I to authenticated', name);
    execute format('create policy "Owner reads" on public.%I for select to authenticated
      using ((select auth.uid()) = user_id)', name);
    execute format('create policy "Owner adds" on public.%I for insert to authenticated
      with check ((select auth.uid()) = user_id)', name);
    execute format('create policy "Owner changes" on public.%I for update to authenticated
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', name);
  end loop;
end;
$$;

-- Photos: private, at <user id>/<path on the phone>. There is no update policy, because a photo is
-- never replaced: a new one gets a new path.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('garments', 'garments', false, 10485760, array['image/webp', 'image/png', 'image/jpeg']);

create policy "Owner reads photos" on storage.objects for select to authenticated
  using (bucket_id = 'garments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owner adds photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'garments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owner deletes photos" on storage.objects for delete to authenticated
  using (bucket_id = 'garments' and (storage.foldername(name))[1] = (select auth.uid())::text);
