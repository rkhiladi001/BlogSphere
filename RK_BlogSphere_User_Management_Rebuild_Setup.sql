-- RK BlogSphere — User Management rebuild migration
-- Run once in Supabase SQL Editor as the project owner.
-- This does not delete users, posts, comments, or existing role values.

begin;

-- 1) Optional profile phone field.
alter table public.profiles add column if not exists phone text;

-- 2) Support the six displayed roles while retaining legacy 'user' rows.
do $$
declare c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.profiles
  add constraint profiles_role_allowed_check
  check (role in ('user','reader','contributor','author','editor','admin','super_admin'));

create index if not exists profiles_role_created_at_idx
  on public.profiles (role, created_at desc);

-- 3) Private audit history. Only the service-role Edge Function can read/write it.
create table if not exists public.p5_user_management_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  target_user_id uuid,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists p5_user_management_audit_created_idx
  on public.p5_user_management_audit (created_at desc);
create index if not exists p5_user_management_audit_target_idx
  on public.p5_user_management_audit (target_user_id, created_at desc);
alter table public.p5_user_management_audit enable row level security;
revoke all on public.p5_user_management_audit from anon, authenticated;
grant all on public.p5_user_management_audit to service_role;

-- 4) Reusable Super Admin test for policies (auth user only; not a UI-only check).
create or replace function public.rkb_is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and lower(p.role::text) = 'super_admin'
  );
$$;
grant execute on function public.rkb_is_super_admin() to authenticated, service_role;

-- 5) Repair the existing role guard.
-- Authenticated requests must belong to a Super Admin.
-- The protected Edge Function uses the service_role JWT and is permitted here.
-- SQL Editor sessions without a Super Admin JWT are still rejected for role changes.
create or replace function public.rkb_guard_profile_role_change()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_jwt_role text;
begin
  if new.role is distinct from old.role then
    v_jwt_role := coalesce(
      nullif(auth.role(), ''),
      nullif(current_setting('request.jwt.claim.role', true), ''),
      ''
    );

    if v_jwt_role in ('service_role', 'supabase_admin') then
      return new;
    end if;

    if not public.rkb_is_super_admin() then
      raise exception 'Only a Super Admin can change user roles.';
    end if;
  end if;
  return new;
end;
$$;

-- Recreate the named trigger only; other profile triggers remain untouched.
drop trigger if exists rkb_guard_profile_role_change on public.profiles;
create trigger rkb_guard_profile_role_change
before update of role on public.profiles
for each row execute function public.rkb_guard_profile_role_change();

-- 6) Private profile visibility: users can read their own row; only Super Admin
-- can read other private profile fields. Public author cards should use public_profiles.
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
drop policy if exists "profiles public read" on public.profiles;
drop policy if exists "profiles admin read" on public.profiles;
drop policy if exists "profiles super admin read" on public.profiles;
create policy "profiles super admin read"
on public.profiles for select to authenticated
using (public.rkb_is_super_admin());

-- Prevent Admin/Editor policies from providing a broad update path to profiles.
drop policy if exists "profiles admin update" on public.profiles;
drop policy if exists "profiles super admin update" on public.profiles;
create policy "profiles super admin update"
on public.profiles for update to authenticated
using (public.rkb_is_super_admin())
with check (public.rkb_is_super_admin());

-- Retain the existing self-read and self-update policies. The existing self-update
-- policy must continue requiring role = current_user_role(), so members cannot self-promote.

-- 7) Contributor can submit and manage own drafts, but not publish or feature.
create or replace function public.enforce_post_workflow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r text;
begin
  r := public.current_user_role();

  if r in ('admin','super_admin','editor') then
    return new;
  end if;

  if r in ('author','contributor') then
    if tg_op = 'INSERT' then
      if new.status = 'published' then new.status := 'pending'; end if;
      new.featured := false;
    elsif tg_op = 'UPDATE' then
      if new.status = 'published' and old.status <> 'published' then
        new.status := 'pending';
      end if;
      new.featured := old.featured;
    end if;
  end if;

  return new;
end;
$$;

drop policy if exists "posts author insert" on public.posts;
create policy "posts author insert"
on public.posts for insert to authenticated
with check (
  author_id = auth.uid()
  and public.current_user_role() in ('contributor','author','editor','admin','super_admin')
);

drop policy if exists "posts owner or editor update" on public.posts;
create policy "posts owner or editor update"
on public.posts for update to authenticated
using (author_id = auth.uid() or public.is_editor())
with check (
  (author_id = auth.uid() and public.current_user_role() in ('contributor','author','editor','admin','super_admin'))
  or public.is_editor()
);

commit;

-- Verification (read-only)
select role, count(*) as total_users
from public.profiles
group by role
order by role;

select policyname, cmd, roles
from pg_policies
where schemaname = 'public' and tablename = 'profiles'
order by policyname;
