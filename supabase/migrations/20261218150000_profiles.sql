-- One row per account: what the owner set up, so that a new phone gets it back. Synced like the
-- other tables, with the newest version winning. id is always 'me'.
create table public.profiles (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id = 'me'),
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  display_name text not null default '',
  outfit_count smallint check (outfit_count between 3 and 5),
  -- [{ "id": "...", "slot": "shoes" }]. Locked in garments.
  locked jsonb not null default '[]' check (jsonb_typeof(locked) = 'array'),
  -- Null until the owner chooses: then every category is on.
  categories jsonb check (categories is null or jsonb_typeof(categories) = 'array'),
  occasions_enabled boolean not null default false,
  rev bigint not null default 0,
  primary key (user_id, id)
);

create trigger accept_newer before insert or update on public.profiles
  for each row execute function public.accept_newer();
create index on public.profiles (user_id, rev);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
create policy "Owner reads" on public.profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Owner adds" on public.profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Owner changes" on public.profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Occasions a garment suits, such as ["work", "formal"]. Empty means untagged.
alter table public.garments add column occasions jsonb not null default '[]'
  check (jsonb_typeof(occasions) = 'array');
