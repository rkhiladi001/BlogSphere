-- RK BlogSphere additions: public settings, vault table, policies
-- Run in Supabase SQL editor as project owner.
-- Public site_settings should have columns key text, value text.

create table if not exists public.super_admin_vault (
 id uuid primary key default gen_random_uuid(),
 title text not null,
 url text,
 login_id text,
 password_value text,
 notes text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

alter table public.super_admin_vault enable row level security;
revoke all on public.super_admin_vault from anon, authenticated;
grant select, insert, update, delete on public.super_admin_vault to authenticated;

-- SECURITY: authorization uses profiles.role. Adjust role column/table if your schema differs.
drop policy if exists "vault superadmin only" on public.super_admin_vault;
create policy "vault superadmin only" on public.super_admin_vault
 for all to authenticated using (
  exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='super_admin')
 ) with check (
  exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='super_admin')
 );

-- Ensure RLS on site settings, if this table exists. Existing policies may need merging.
-- Public reads are required for shared branding/theme/link settings.
-- Do not expose private vault data via site_settings.
