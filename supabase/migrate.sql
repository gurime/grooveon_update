-- ACCOUNTS (private: plan + admin) and PROFILES (public: social) ---------
create table if not exists public.accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free','premium')),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text,
  avatar_url text,
  bio text,
  created_at timestamptz not null default now()
);
alter table public.accounts enable row level security;
alter table public.profiles enable row level security;

create policy "Read own account" on public.accounts
  for select to authenticated using (user_id = (select auth.uid()));
-- no write policies on accounts: only the SQL editor / service role (Stripe webhook) can change plans

create policy "Profiles visible to signed-in users" on public.profiles
  for select to authenticated using (true);
create policy "Edit own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.accounts (user_id) values (new.id) on conflict do nothing;
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data ->> 'display_name') on conflict do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- backfill users that already exist (you)
insert into public.accounts (user_id) select id from auth.users on conflict do nothing;
insert into public.profiles (id, display_name)
  select id, raw_user_meta_data ->> 'display_name' from auth.users on conflict do nothing;

-- HELPERS -----------------------------------------------------------------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.accounts where user_id = (select auth.uid())), false);
$$;
create or replace function public.is_premium() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select plan = 'premium' or is_admin from public.accounts where user_id = (select auth.uid())), false);
$$;
create or replace function public.upload_limit() returns integer
language sql stable security definer set search_path = '' as $$
  select case when public.is_premium() then 500 else 3 end;   -- free users: 3 uploads
$$;

-- TRACKS: catalog (owner_id null) + personal uploads (owner_id = user) ------
alter table public.tracks
  add column if not exists owner_id uuid references auth.users(id) on delete cascade,
  add column if not exists access text not null default 'free' check (access in ('free','premium')),
  add column if not exists cover_path text;
alter table public.tracks drop column if exists uploaded_by;

drop policy if exists "Signed-in users can read tracks" on public.tracks;
drop policy if exists "Owner can add tracks" on public.tracks;

create policy "See catalog and own uploads" on public.tracks
  for select to authenticated
  using (owner_id is null or owner_id = (select auth.uid()));

create policy "Add tracks" on public.tracks
  for insert to authenticated
  with check (
    (owner_id = (select auth.uid()) and storage_path like (select auth.uid())::text || '/%')
    or (owner_id is null and storage_path like 'catalog/%' and public.is_admin())
  );

create policy "Edit tracks" on public.tracks
  for update to authenticated
  using (owner_id = (select auth.uid()) or (owner_id is null and public.is_admin()))
  with check (owner_id = (select auth.uid()) or (owner_id is null and public.is_admin()));

create policy "Delete tracks" on public.tracks
  for delete to authenticated
  using (owner_id = (select auth.uid()) or (owner_id is null and public.is_admin()));

create or replace function public.enforce_upload_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.owner_id is not null
     and (select count(*) from public.tracks where owner_id = new.owner_id) >= public.upload_limit() then
    raise exception 'Upload limit reached for your plan';
  end if;
  return new;
end; $$;
drop trigger if exists tracks_upload_limit on public.tracks;
create trigger tracks_upload_limit before insert on public.tracks
  for each row execute function public.enforce_upload_limit();

-- STORAGE: music bucket ---------------------------------------------------
update storage.buckets set allowed_mime_types = array[
  'audio/aac','audio/flac','audio/mp4','audio/x-m4a','audio/m4a',
  'audio/mpeg','audio/ogg','audio/wav','audio/webm','audio/x-wav'
] where id = 'grooveon-music';

drop policy if exists "Signed-in users can read catalog files" on storage.objects;
drop policy if exists "Owner can upload catalog files" on storage.objects;
drop policy if exists "Owner can delete catalog files" on storage.objects;
drop policy if exists "GrooveOn users can upload their own tracks" on storage.objects;

-- listening to the catalog: free tracks for everyone, premium tracks for premium
create policy "Play catalog files allowed by plan" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'grooveon-music'
    and (storage.foldername(name))[1] = 'catalog'
    and exists (
      select 1 from public.tracks t
      where t.storage_path = name and t.owner_id is null
        and (t.access = 'free' or public.is_premium())
    )
  );

-- personal uploads: own folder, capped by plan
create policy "Upload own tracks within plan limit" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'grooveon-music'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and (
      select count(*) from storage.objects o
      where o.bucket_id = 'grooveon-music'
        and (storage.foldername(o.name))[1] = (select auth.uid()::text)
    ) < public.upload_limit()
  );

create policy "Admin uploads catalog files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'grooveon-music' and (storage.foldername(name))[1] = 'catalog' and public.is_admin());
create policy "Admin deletes catalog files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'grooveon-music' and (storage.foldername(name))[1] = 'catalog' and public.is_admin());

-- STORAGE: public covers bucket (album art isn't sensitive) -------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('grooveon-covers', 'grooveon-covers', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "Admin uploads covers" on storage.objects
  for insert to authenticated with check (bucket_id = 'grooveon-covers' and public.is_admin());
create policy "Admin deletes covers" on storage.objects
  for delete to authenticated using (bucket_id = 'grooveon-covers' and public.is_admin());

-- LIKES ---------------------------------------------------------------------
create table public.liked_tracks (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, track_id)
);
alter table public.liked_tracks enable row level security;
create policy "Manage own likes" on public.liked_tracks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- PLAYLISTS (UI comes next) ------------------------------------------------
create table public.playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text,
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.playlist_tracks (
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  position integer not null default 0,
  added_at timestamptz not null default now(),
  primary key (playlist_id, track_id)
);
alter table public.playlists enable row level security;
alter table public.playlist_tracks enable row level security;

create policy "See own and public playlists" on public.playlists
  for select to authenticated using (owner_id = (select auth.uid()) or is_public);
create policy "Manage own playlists" on public.playlists
  for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "See tracks of visible playlists" on public.playlist_tracks
  for select to authenticated
  using (exists (select 1 from public.playlists p where p.id = playlist_id));
create policy "Manage tracks of own playlists" on public.playlist_tracks
  for all to authenticated
  using (exists (select 1 from public.playlists p where p.id = playlist_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.playlists p where p.id = playlist_id and p.owner_id = (select auth.uid())));

-- SOCIAL (UI later) ------------------------------------------------------
create table public.follows (
  follower_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
alter table public.follows enable row level security;
create policy "Follows are visible" on public.follows for select to authenticated using (true);
create policy "Follow as yourself" on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()));
create policy "Unfollow as yourself" on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()));