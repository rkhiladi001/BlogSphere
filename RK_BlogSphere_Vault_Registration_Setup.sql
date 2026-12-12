-- RK BlogSphere: Vault PIN recovery + public Registration ON/OFF
-- Run this once in Supabase SQL Editor. Safe/additive for existing Vault records.

create table if not exists public.super_admin_vault_control (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  salt text not null,
  check_iv text not null,
  check_ciphertext text not null,
  kdf_iterations integer not null default 1000000,
  key_wrap_iv text,
  key_wrap_ciphertext text,
  recovery_salt text,
  recovery_iv text,
  recovery_ciphertext text,
  recovery_kdf_iterations integer
);

alter table public.super_admin_vault_control add column if not exists salt text;
alter table public.super_admin_vault_control add column if not exists check_iv text;
alter table public.super_admin_vault_control add column if not exists check_ciphertext text;
alter table public.super_admin_vault_control add column if not exists kdf_iterations integer default 1000000;
alter table public.super_admin_vault_control add column if not exists key_wrap_iv text;
alter table public.super_admin_vault_control add column if not exists key_wrap_ciphertext text;
alter table public.super_admin_vault_control add column if not exists recovery_salt text;
alter table public.super_admin_vault_control add column if not exists recovery_iv text;
alter table public.super_admin_vault_control add column if not exists recovery_ciphertext text;
alter table public.super_admin_vault_control add column if not exists recovery_kdf_iterations integer;

create unique index if not exists super_admin_vault_control_owner_uidx
  on public.super_admin_vault_control(owner_id);

create or replace function public.rkb_is_current_user_super_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and regexp_replace(lower(trim(coalesce(p.role, ''))), '[[:space:]-]+', '_', 'g') in ('super_admin', 'superadmin')
  );
$$;

revoke all on function public.rkb_is_current_user_super_admin() from public, anon;
grant execute on function public.rkb_is_current_user_super_admin() to authenticated;

alter table public.super_admin_vault_control enable row level security;
drop policy if exists rkb_vault_control_select_super_admin on public.super_admin_vault_control;
drop policy if exists rkb_vault_control_insert_super_admin on public.super_admin_vault_control;
drop policy if exists rkb_vault_control_update_super_admin on public.super_admin_vault_control;
create policy rkb_vault_control_select_super_admin
  on public.super_admin_vault_control for select to authenticated
  using (owner_id = auth.uid() and public.rkb_is_current_user_super_admin());
create policy rkb_vault_control_insert_super_admin
  on public.super_admin_vault_control for insert to authenticated
  with check (owner_id = auth.uid() and public.rkb_is_current_user_super_admin());
create policy rkb_vault_control_update_super_admin
  on public.super_admin_vault_control for update to authenticated
  using (owner_id = auth.uid() and public.rkb_is_current_user_super_admin())
  with check (owner_id = auth.uid() and public.rkb_is_current_user_super_admin());
-- A restrictive policy is an additional AND guard, so older permissive policies
-- cannot accidentally broaden access to this encryption-key metadata table.
drop policy if exists rkb_vault_control_restrict_super_admin on public.super_admin_vault_control;
create policy rkb_vault_control_restrict_super_admin
  on public.super_admin_vault_control as restrictive for all to authenticated
  using (owner_id = auth.uid() and public.rkb_is_current_user_super_admin())
  with check (owner_id = auth.uid() and public.rkb_is_current_user_super_admin());
grant select, insert, update on public.super_admin_vault_control to authenticated;

-- Default is ON for sites that do not yet have the setting, preserving current behaviour.
insert into public.site_settings(key, value)
values ('registration_enabled', 'true'::jsonb)
on conflict (key) do nothing;

create or replace function public.get_public_registration_status()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select coalesce((
    select case
      when jsonb_typeof(s.value) = 'boolean' then (s.value #>> '{}')::boolean
      when jsonb_typeof(s.value) = 'string' then lower(trim(s.value #>> '{}')) in ('true', '1', 'yes', 'on')
      else true
    end
    from public.site_settings s
    where s.key = 'registration_enabled'
    limit 1
  ), true);
$$;
revoke all on function public.get_public_registration_status() from public;
grant execute on function public.get_public_registration_status() to anon, authenticated;

-- Use Supabase Auth's supported Before User Created hook rather than an auth.users
-- trigger. In the Dashboard, select this function under Authentication > Hooks.
create or replace function public.rkb_before_user_created_registration_gate(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(public.get_public_registration_status(), true) then
    return '{}'::jsonb;
  end if;
  return pg_catalog.jsonb_build_object(
    'error', pg_catalog.jsonb_build_object(
      'http_code', 403,
      'message', 'New account registrations are currently disabled by the website administrator.'
    )
  );
end;
$$;
revoke all on function public.rkb_before_user_created_registration_gate(jsonb) from public, anon, authenticated;
grant execute on function public.rkb_before_user_created_registration_gate(jsonb) to supabase_auth_admin;

-- Remove the earlier draft trigger if it was installed. The Auth Hook is the
-- supported, explicit enforcement point for new-user creation.
drop trigger if exists rkb_block_public_signup_when_disabled on auth.users;
drop function if exists public.rkb_block_public_signup_when_disabled();

comment on function public.get_public_registration_status() is 'Returns the public registration ON/OFF setting for the RK BlogSphere signup interface.';
comment on function public.rkb_before_user_created_registration_gate(jsonb) is 'Supabase Before User Created Auth Hook enforcing the RK BlogSphere public registration ON/OFF setting.';
comment on table public.super_admin_vault_control is 'Stores only Vault key-check, wrapped key and recovery-code envelopes; plaintext PINs/recovery codes are never stored.';
