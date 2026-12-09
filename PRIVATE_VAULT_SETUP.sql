-- RK BlogSphere: encrypted Super Admin Private Vault setup
-- Run once in Supabase SQL Editor. This creates only the new vault tables and private bucket.
-- IMPORTANT: Do not put service_role keys in the website. This vault uses the logged-in
-- Supabase user, browser-side AES-GCM encryption and restrictive RLS/storage policies.

create table if not exists public.super_admin_vault_control (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  salt text not null,
  check_iv text not null,
  check_ciphertext text not null,
  kdf_iterations integer not null default 1000000,
  created_at timestamptz not null default now()
);

-- Existing vaults keep their original PBKDF2 work factor for backward compatibility.
alter table public.super_admin_vault_control
  add column if not exists kdf_iterations integer not null default 310000;

create table if not exists public.super_admin_vault_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  url text not null,
  iv text not null,
  encrypted_payload text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.super_admin_vault_files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  file_size bigint not null default 0,
  iv text not null,
  created_at timestamptz not null default now()
);

alter table public.super_admin_vault_control enable row level security;
alter table public.super_admin_vault_records enable row level security;
alter table public.super_admin_vault_files enable row level security;

-- Access remains restricted to the authenticated user's own rows AND Super Admin role.
do $$ begin
  drop policy if exists "super_admin_vault_control_select" on public.super_admin_vault_control;
  drop policy if exists "super_admin_vault_control_insert" on public.super_admin_vault_control;
  drop policy if exists "super_admin_vault_control_update" on public.super_admin_vault_control;
  drop policy if exists "super_admin_vault_records_select" on public.super_admin_vault_records;
  drop policy if exists "super_admin_vault_records_insert" on public.super_admin_vault_records;
  drop policy if exists "super_admin_vault_records_delete" on public.super_admin_vault_records;
  drop policy if exists "super_admin_vault_files_select" on public.super_admin_vault_files;
  drop policy if exists "super_admin_vault_files_insert" on public.super_admin_vault_files;
  drop policy if exists "super_admin_vault_files_delete" on public.super_admin_vault_files;
end $$;

create policy "super_admin_vault_control_select" on public.super_admin_vault_control
for select to authenticated using (
  owner_id = auth.uid() and lower(replace(replace(public.current_user_role()::text, ' ', '_'), '-', '_')) in ('super_admin', 'superadmin')
);
create policy "super_admin_vault_control_insert" on public.super_admin_vault_control
for insert to authenticated with check (
  owner_id = auth.uid() and lower(replace(replace(public.current_user_role()::text, ' ', '_'), '-', '_')) in ('super_admin', 'superadmin')
);
create policy "super_admin_vault_control_update" on public.super_admin_vault_control
for update to authenticated using (
  owner_id = auth.uid() and lower(replace(replace(public.current_user_role()::text, ' ', '_'), '-', '_')) in ('super_admin', 'superadmin')
) with check (owner_id = auth.uid() and lower(replace(replace(public.current_user_role()::text, ' ', '_'), '-', '_')) in ('super_admin', 'superadmin'));

create policy "super_admin_vault_records_select" on public.super_admin_vault_records
for select to authenticated using (
  owner_id = auth.uid() and lower(replace(replace(public.current_user_role()::text, ' ', '_'), '-', '_')) in ('super_admin', 'superadmin')
);
create policy "super_admin_vault_records_insert" on public.super_admin_vault_records
for insert to authenticated with check (
  owner_id = auth.uid() and lower(replace(replace(public.current_user_role()::text, ' ', '_'), '-', '_')) in ('super_admin', 'superadmin')
);
create policy "super_admin_vault_records_delete" on public.super_admin_vault_records
for delete to authenticated using (
  owner_id = auth.uid() and lower(replace(replace(public.current_user_role()::text, ' ', '_'), '-', '_')) in ('super_admin', 'superadmin')
);

create policy "super_admin_vault_files_select" on public.super_admin_vault_files
for select to authenticated using (
  owner_id = auth.uid() and lower(replace(replace(public.current_user_role()::text, ' ', '_'), '-', '_')) in ('super_admin', 'superadmin')
);
create policy "super_admin_vault_files_insert" on public.super_admin_vault_files
for insert to authenticated with check (
  owner_id = auth.uid() and lower(replace(replace(public.current_user_role()::text, ' ', '_'), '-', '_')) in ('super_admin', 'superadmin') and storage_path like auth.uid()::text || '/%'
);
create policy "super_admin_vault_files_delete" on public.super_admin_vault_files
for delete to authenticated using (
  owner_id = auth.uid() and lower(replace(replace(public.current_user_role()::text, ' ', '_'), '-', '_')) in ('super_admin', 'superadmin')
);

revoke all on public.super_admin_vault_control from anon, public;
revoke all on public.super_admin_vault_records from anon, public;
revoke all on public.super_admin_vault_files from anon, public;
grant select, insert, update on public.super_admin_vault_control to authenticated;
grant select, insert, delete on public.super_admin_vault_records to authenticated;
grant select, insert, delete on public.super_admin_vault_files to authenticated;

-- Private bucket for encrypted ZIP blobs; max file size is 100 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rk-super-admin-vault', 'rk-super-admin-vault', false, 104857600, array['application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = 104857600, allowed_mime_types = array['application/octet-stream'];

do $$ begin
  drop policy if exists "rk_super_admin_vault_storage_select" on storage.objects;
  drop policy if exists "rk_super_admin_vault_storage_insert" on storage.objects;
  drop policy if exists "rk_super_admin_vault_storage_delete" on storage.objects;
end $$;

create policy "rk_super_admin_vault_storage_select" on storage.objects
for select to authenticated using (
  bucket_id = 'rk-super-admin-vault'
  and (storage.foldername(name))[1] = auth.uid()::text
  and lower(replace(replace(public.current_user_role()::text, ' ', '_'), '-', '_')) in ('super_admin', 'superadmin')
);
create policy "rk_super_admin_vault_storage_insert" on storage.objects
for insert to authenticated with check (
  bucket_id = 'rk-super-admin-vault'
  and (storage.foldername(name))[1] = auth.uid()::text
  and lower(replace(replace(public.current_user_role()::text, ' ', '_'), '-', '_')) in ('super_admin', 'superadmin')
);
create policy "rk_super_admin_vault_storage_delete" on storage.objects
for delete to authenticated using (
  bucket_id = 'rk-super-admin-vault'
  and (storage.foldername(name))[1] = auth.uid()::text
  and lower(replace(replace(public.current_user_role()::text, ' ', '_'), '-', '_')) in ('super_admin', 'superadmin')
);

-- The old public/plaintext table named super_admin_vault is not used by this new UI.
-- If you previously saved credentials there, review and securely remove those old rows/table
-- after confirming you no longer need them. This script intentionally does not drop old data.

-- Refresh PostgREST's schema cache so the frontend can see the newly-created tables.
notify pgrst, 'reload schema';
