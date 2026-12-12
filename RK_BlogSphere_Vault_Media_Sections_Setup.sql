-- RK BlogSphere: Secure Vault media sections (Photos, Videos, PDF)
-- Additive migration. Keeps existing encrypted credentials and source ZIP archive tables unchanged.
-- Run once in Supabase Dashboard > SQL Editor.

begin;

create table if not exists public.super_admin_vault_sections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 60),
  description text not null default '' check (char_length(description) <= 160),
  icon text not null default '📁' check (char_length(icon) <= 12),
  created_at timestamptz not null default now()
);

create unique index if not exists super_admin_vault_sections_owner_name_uidx
  on public.super_admin_vault_sections(owner_id, lower(name));

create table if not exists public.super_admin_vault_media (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  section_id uuid not null references public.super_admin_vault_sections(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null check (mime_type in (
    'image/jpeg','image/png','image/webp','image/gif','image/avif',
    'video/mp4','video/webm','video/quicktime','application/pdf'
  )),
  file_size bigint not null check (file_size between 1 and 52428800),
  iv text not null,
  created_at timestamptz not null default now(),
  constraint super_admin_vault_media_storage_path_owner_check
    check (storage_path like owner_id::text || '/%')
);

create index if not exists super_admin_vault_media_owner_section_created_idx
  on public.super_admin_vault_media(owner_id, section_id, created_at desc);

alter table public.super_admin_vault_sections enable row level security;
alter table public.super_admin_vault_media enable row level security;

revoke all on public.super_admin_vault_sections from anon, public;
revoke all on public.super_admin_vault_media from anon, public;
grant select, insert, update, delete on public.super_admin_vault_sections to authenticated;
grant select, insert, delete on public.super_admin_vault_media to authenticated;

drop policy if exists rk_sa_vault_sections_select on public.super_admin_vault_sections;
drop policy if exists rk_sa_vault_sections_insert on public.super_admin_vault_sections;
drop policy if exists rk_sa_vault_sections_update on public.super_admin_vault_sections;
drop policy if exists rk_sa_vault_sections_delete on public.super_admin_vault_sections;

create policy rk_sa_vault_sections_select on public.super_admin_vault_sections
for select to authenticated
using (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(replace(replace(trim(coalesce(p.role::text,'')), ' ', '_'), '-', '_')) in ('super_admin','superadmin')
  )
);

create policy rk_sa_vault_sections_insert on public.super_admin_vault_sections
for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(replace(replace(trim(coalesce(p.role::text,'')), ' ', '_'), '-', '_')) in ('super_admin','superadmin')
  )
);

create policy rk_sa_vault_sections_update on public.super_admin_vault_sections
for update to authenticated
using (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(replace(replace(trim(coalesce(p.role::text,'')), ' ', '_'), '-', '_')) in ('super_admin','superadmin')
  )
)
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(replace(replace(trim(coalesce(p.role::text,'')), ' ', '_'), '-', '_')) in ('super_admin','superadmin')
  )
);

create policy rk_sa_vault_sections_delete on public.super_admin_vault_sections
for delete to authenticated
using (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(replace(replace(trim(coalesce(p.role::text,'')), ' ', '_'), '-', '_')) in ('super_admin','superadmin')
  )
);

drop policy if exists rk_sa_vault_media_select on public.super_admin_vault_media;
drop policy if exists rk_sa_vault_media_insert on public.super_admin_vault_media;
drop policy if exists rk_sa_vault_media_delete on public.super_admin_vault_media;

create policy rk_sa_vault_media_select on public.super_admin_vault_media
for select to authenticated
using (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(replace(replace(trim(coalesce(p.role::text,'')), ' ', '_'), '-', '_')) in ('super_admin','superadmin')
  )
);

create policy rk_sa_vault_media_insert on public.super_admin_vault_media
for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(replace(replace(trim(coalesce(p.role::text,'')), ' ', '_'), '-', '_')) in ('super_admin','superadmin')
  )
  and exists (
    select 1 from public.super_admin_vault_sections s
    where s.id = section_id and s.owner_id = (select auth.uid())
  )
);

create policy rk_sa_vault_media_delete on public.super_admin_vault_media
for delete to authenticated
using (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(replace(replace(trim(coalesce(p.role::text,'')), ' ', '_'), '-', '_')) in ('super_admin','superadmin')
  )
);

-- Dedicated private bucket; encrypted bytes are stored as application/octet-stream.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'rk-super-admin-vault-media',
  'rk-super-admin-vault-media',
  false,
  52428816,
  array['application/octet-stream']::text[]
)
on conflict (id) do update set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists rk_sa_vault_media_objects_select on storage.objects;
drop policy if exists rk_sa_vault_media_objects_insert on storage.objects;
drop policy if exists rk_sa_vault_media_objects_delete on storage.objects;

create policy rk_sa_vault_media_objects_select on storage.objects
for select to authenticated
using (
  bucket_id = 'rk-super-admin-vault-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(replace(replace(trim(coalesce(p.role::text,'')), ' ', '_'), '-', '_')) in ('super_admin','superadmin')
  )
);

create policy rk_sa_vault_media_objects_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'rk-super-admin-vault-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(replace(replace(trim(coalesce(p.role::text,'')), ' ', '_'), '-', '_')) in ('super_admin','superadmin')
  )
);

create policy rk_sa_vault_media_objects_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'rk-super-admin-vault-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(replace(replace(trim(coalesce(p.role::text,'')), ' ', '_'), '-', '_')) in ('super_admin','superadmin')
  )
);

commit;

-- Read-only verification
select 'sections_table' as item, to_regclass('public.super_admin_vault_sections')::text as result
union all
select 'media_table', to_regclass('public.super_admin_vault_media')::text;

select id, name, public, file_size_limit
from storage.buckets
where id = 'rk-super-admin-vault-media';
