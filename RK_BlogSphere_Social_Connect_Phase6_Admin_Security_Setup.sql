-- RK BlogSphere Social Connect — Phase 6: Admin & Security
-- Additive migration. Existing BlogSphere tables and Admin Panel are untouched.

create extension if not exists pgcrypto;

create table if not exists public.social_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users(id) on delete set null
);

alter table public.social_admins enable row level security;

create or replace function public.is_social_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_admins where user_id = (select auth.uid()));
$$;
revoke all on function public.is_social_admin() from public;
grant execute on function public.is_social_admin() to authenticated;

drop policy if exists "social admins view admin list" on public.social_admins;
create policy "social admins view admin list" on public.social_admins for select to authenticated using (public.is_social_admin());
grant select on public.social_admins to authenticated;

create table if not exists public.social_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_user_id uuid references auth.users(id) on delete set null,
  post_id uuid references public.social_posts(id) on delete set null,
  reason text not null check (char_length(btrim(reason)) between 3 and 1000),
  status text not null default 'pending' check (status in ('pending','reviewing','resolved','dismissed')),
  admin_note text not null default '',
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists social_reports_status_created_idx on public.social_reports(status, created_at desc);
alter table public.social_reports enable row level security;
drop policy if exists "users submit social reports" on public.social_reports;
create policy "users submit social reports" on public.social_reports for insert to authenticated with check (reporter_id = auth.uid() and (reported_user_id is not null or post_id is not null) and (reported_user_id is null or reported_user_id <> auth.uid()));
drop policy if exists "users view own social reports" on public.social_reports;
create policy "users view own social reports" on public.social_reports for select to authenticated using (reporter_id = auth.uid() or public.is_social_admin());
drop policy if exists "social admins manage reports" on public.social_reports;
create policy "social admins manage reports" on public.social_reports for update to authenticated using (public.is_social_admin()) with check (public.is_social_admin());
grant select, insert, update on public.social_reports to authenticated;

create table if not exists public.social_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint social_block_no_self check (blocker_id <> blocked_id)
);
alter table public.social_blocks enable row level security;
create index if not exists social_blocks_blocked_idx on public.social_blocks(blocked_id);
drop policy if exists "users view their own blocks" on public.social_blocks;
create policy "users view their own blocks" on public.social_blocks for select to authenticated using (blocker_id = auth.uid());
drop policy if exists "users block others" on public.social_blocks;
create policy "users block others" on public.social_blocks for insert to authenticated with check (blocker_id = auth.uid());
drop policy if exists "users unblock others" on public.social_blocks;
create policy "users unblock others" on public.social_blocks for delete to authenticated using (blocker_id = auth.uid());
grant select, insert, delete on public.social_blocks to authenticated;

create table if not exists public.social_moderation_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (char_length(btrim(action)) between 2 and 100),
  target_user_id uuid references auth.users(id) on delete set null,
  target_post_id uuid references public.social_posts(id) on delete set null,
  details text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists social_moderation_logs_created_idx on public.social_moderation_logs(created_at desc);
alter table public.social_moderation_logs enable row level security;
drop policy if exists "social admins read moderation logs" on public.social_moderation_logs;
create policy "social admins read moderation logs" on public.social_moderation_logs for select to authenticated using (public.is_social_admin());
drop policy if exists "social admins create moderation logs" on public.social_moderation_logs;
create policy "social admins create moderation logs" on public.social_moderation_logs for insert to authenticated with check (admin_id = auth.uid() and public.is_social_admin());
grant select, insert on public.social_moderation_logs to authenticated;

drop policy if exists "social admins moderate posts" on public.social_posts;
create policy "social admins moderate posts" on public.social_posts for all to authenticated using (public.is_social_admin()) with check (public.is_social_admin());
drop policy if exists "social admins moderate comments" on public.social_post_comments;
create policy "social admins moderate comments" on public.social_post_comments for all to authenticated using (public.is_social_admin()) with check (public.is_social_admin());
drop policy if exists "social admins moderate groups" on public.social_groups;
create policy "social admins moderate groups" on public.social_groups for all to authenticated using (public.is_social_admin()) with check (public.is_social_admin());

comment on table public.social_admins is 'Separate administrator permissions for RK Social Connect.';
comment on table public.social_reports is 'User reports for Social Connect moderation.';
comment on table public.social_blocks is 'User-controlled block relationships in Social Connect.';
comment on table public.social_moderation_logs is 'Audit log for Social Connect administrator actions.';
