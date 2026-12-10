-- RK BlogSphere Gallery Phase 1: core media library, folders, search/filter support.
-- Safe upgrade for the current gallery_items + gallery_folders installation.
-- Keeps legacy gallery_images metadata and gallery-images storage objects intact.
-- Run once in Supabase SQL Editor after the Gallery Database Repair has succeeded.

begin;

-- 1) Ensure folder table and all Phase 1 columns exist.
create table if not exists public.gallery_folders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  section text not null default 'general',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.gallery_folders
  add column if not exists section text default 'general';
alter table public.gallery_folders
  add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.gallery_folders
  add column if not exists created_at timestamptz default now();
alter table public.gallery_folders
  add column if not exists parent_id uuid;

update public.gallery_folders
set section = 'general'
where section is null
   or section not in ('images','videos','audio','pdfs','general');

update public.gallery_folders
set created_at = now()
where created_at is null;

alter table public.gallery_folders
  alter column section set default 'general';
alter table public.gallery_folders
  alter column section set not null;
alter table public.gallery_folders
  alter column created_at set default now();
alter table public.gallery_folders
  alter column created_at set not null;

-- Add the self-reference only once. Deleting a parent keeps its children as top-level folders.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'gallery_folders_parent_id_fkey'
      and conrelid = 'public.gallery_folders'::regclass
  ) then
    alter table public.gallery_folders
      add constraint gallery_folders_parent_id_fkey
      foreign key (parent_id)
      references public.gallery_folders(id)
      on delete set null;
  end if;
end $$;

-- Parent and child folders must stay in the same media section.
create or replace function public.rkb_gallery_validate_folder_parent()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  parent_section text;
begin
  if new.parent_id is null then
    return new;
  end if;

  if new.id is not null and new.parent_id = new.id then
    raise exception 'A folder cannot be its own parent.';
  end if;

  select section into parent_section
  from public.gallery_folders
  where id = new.parent_id;

  if parent_section is null then
    raise exception 'The selected parent folder does not exist.';
  end if;

  if parent_section <> new.section then
    raise exception 'A subfolder must use the same section as its parent folder.';
  end if;

  return new;
end;
$$;

drop trigger if exists rkb_gallery_validate_folder_parent_trigger on public.gallery_folders;
create trigger rkb_gallery_validate_folder_parent_trigger
before insert or update
on public.gallery_folders
for each row execute function public.rkb_gallery_validate_folder_parent();

create index if not exists gallery_folders_parent_id_idx
  on public.gallery_folders(parent_id);
create index if not exists gallery_folders_section_parent_name_idx
  on public.gallery_folders(section, parent_id, lower(name));

-- 2) Ensure media table exists (normally created by the previous Gallery repair SQL).
create table if not exists public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  file_name text not null,
  storage_bucket text not null default 'gallery-media',
  storage_path text not null,
  mime_type text not null,
  media_kind text not null check (media_kind in ('image','video','audio','pdf')),
  file_size bigint not null default 0 check (file_size >= 0 and file_size <= 52428800),
  folder_id uuid references public.gallery_folders(id) on delete set null,
  uploaded_by uuid references auth.users(id) on delete set null,
  is_public boolean not null default false,
  share_token text unique,
  created_at timestamptz not null default now(),
  unique (storage_bucket, storage_path)
);

-- 3) Migrate any legacy image records not already copied to gallery_items.
-- The original files stay in the existing gallery-images bucket; nothing is moved or deleted.
do $$
begin
  if to_regclass('public.gallery_images') is not null then
    insert into public.gallery_items
      (title, file_name, storage_bucket, storage_path, mime_type,
       media_kind, file_size, uploaded_by, created_at)
    select
      left(coalesce(nullif(trim(file_name), ''), 'Gallery image'), 120),
      file_name,
      'gallery-images',
      storage_path,
      case
        when mime_type in ('image/jpeg','image/png','image/webp','image/gif','image/avif') then mime_type
        else 'image/jpeg'
      end,
      'image',
      greatest(coalesce(file_size, 0), 0),
      uploaded_by,
      coalesce(created_at, now())
    from public.gallery_images
    where storage_path is not null
      and file_name is not null
    on conflict (storage_bucket, storage_path) do nothing;
  end if;
end $$;

-- 4) Refresh indexes and grants needed for folders and moving content.
create index if not exists gallery_items_created_at_idx
  on public.gallery_items(created_at desc);
create index if not exists gallery_items_folder_id_idx
  on public.gallery_items(folder_id);
create index if not exists gallery_items_media_kind_idx
  on public.gallery_items(media_kind);

alter table public.gallery_folders enable row level security;
alter table public.gallery_items enable row level security;

grant select, insert, update, delete on public.gallery_folders to authenticated;
grant select, insert, delete on public.gallery_items to authenticated;
grant update (folder_id, is_public, share_token) on public.gallery_items to authenticated;

-- Keep folder management restricted to the existing Editor/Admin/Super Admin gate.
drop policy if exists rkb_gallery_folders_read on public.gallery_folders;
create policy rkb_gallery_folders_read
  on public.gallery_folders for select to authenticated
  using (auth.uid() is not null);

drop policy if exists rkb_gallery_folders_insert on public.gallery_folders;
create policy rkb_gallery_folders_insert
  on public.gallery_folders for insert to authenticated
  with check (created_by = auth.uid() and public.rkb_gallery_can_manage());

drop policy if exists rkb_gallery_folders_update on public.gallery_folders;
create policy rkb_gallery_folders_update
  on public.gallery_folders for update to authenticated
  using (public.rkb_gallery_can_manage())
  with check (public.rkb_gallery_can_manage());

drop policy if exists rkb_gallery_folders_delete on public.gallery_folders;
create policy rkb_gallery_folders_delete
  on public.gallery_folders for delete to authenticated
  using (public.rkb_gallery_can_manage());

-- 5) Keep PostgREST schema metadata current for parent_id and the table changes.
notify pgrst, 'reload schema';

commit;

-- Verify after running:
-- select to_regclass('public.gallery_items') as gallery_items_table,
--        to_regclass('public.gallery_folders') as gallery_folders_table;
-- select column_name from information_schema.columns
-- where table_schema='public' and table_name='gallery_folders'
-- order by ordinal_position;
