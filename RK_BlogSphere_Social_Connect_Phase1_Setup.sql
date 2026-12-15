-- RK BlogSphere Social Connect — Phase 1
-- Additive migration: creates isolated social tables; does not alter or drop existing tables.
create extension if not exists pgcrypto;

create table if not exists public.social_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  username text not null unique check (username ~ '^[a-z0-9_.-]{3,30}$'),
  bio text not null default '' check (char_length(bio) <= 300),
  visibility text not null default 'public' check (visibility in ('public','private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.social_follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint social_no_self_follow check (follower_id <> following_id)
);

create index if not exists social_profiles_username_idx on public.social_profiles (username);
create index if not exists social_follows_following_status_idx on public.social_follows (following_id,status);
create index if not exists social_follows_follower_status_idx on public.social_follows (follower_id,status);

create or replace function public.social_set_follow_status()
returns trigger language plpgsql security definer set search_path = public
as $$
declare target_visibility text;
begin
  select visibility into target_visibility from public.social_profiles where id = new.following_id;
  if target_visibility is null then
    raise exception 'Target user has not created a Social Connect profile.';
  end if;
  if tg_op = 'INSERT' then
    new.status := case when target_visibility = 'public' then 'accepted' else 'pending' end;
  elsif tg_op = 'UPDATE' then
    if new.follower_id <> old.follower_id or new.following_id <> old.following_id then
      raise exception 'Follow relationship endpoints cannot be changed.';
    end if;
    if old.status <> 'pending' or target_visibility <> 'private' then
      raise exception 'Only pending requests to private profiles can be reviewed.';
    end if;
    if new.status not in ('accepted','declined') then
      raise exception 'Invalid follow request decision.';
    end if;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists social_follow_status_guard on public.social_follows;
create trigger social_follow_status_guard
before insert or update on public.social_follows
for each row execute function public.social_set_follow_status();

alter table public.social_profiles enable row level security;
alter table public.social_follows enable row level security;

drop policy if exists "social profiles visible to authenticated users" on public.social_profiles;
create policy "social profiles visible to authenticated users"
on public.social_profiles for select to authenticated using (true);

drop policy if exists "users create own social profile" on public.social_profiles;
create policy "users create own social profile"
on public.social_profiles for insert to authenticated with check (id = auth.uid());

drop policy if exists "users update own social profile" on public.social_profiles;
create policy "users update own social profile"
on public.social_profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "participants read follow relationships" on public.social_follows;
create policy "participants read follow relationships"
on public.social_follows for select to authenticated using (follower_id = auth.uid() or following_id = auth.uid());

drop policy if exists "users create own follow relationship" on public.social_follows;
create policy "users create own follow relationship"
on public.social_follows for insert to authenticated with check (follower_id = auth.uid() and following_id <> auth.uid());

drop policy if exists "profile owners review pending follow requests" on public.social_follows;
create policy "profile owners review pending follow requests"
on public.social_follows for update to authenticated
using (following_id = auth.uid() and status = 'pending')
with check (following_id = auth.uid() and status in ('accepted','declined'));

drop policy if exists "participants remove follow relationship" on public.social_follows;
create policy "participants remove follow relationship"
on public.social_follows for delete to authenticated using (follower_id = auth.uid() or following_id = auth.uid());

grant select, insert, update on public.social_profiles to authenticated;
grant select, insert, update, delete on public.social_follows to authenticated;

comment on table public.social_profiles is 'RK Social Connect profiles, isolated from existing BlogSphere account profiles.';
comment on table public.social_follows is 'RK Social Connect follow graph. Public profiles auto-accept; private profiles require approval.';
