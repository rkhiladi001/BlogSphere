-- RK BlogSphere: Gallery folders
-- Safe additive migration. Existing media rows and Storage objects are preserved.
-- Run this once in Supabase SQL Editor before deploying the Gallery folder UI.

create table if not exists public.gallery_folders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint gallery_folders_name_length_check check (length(btrim(name)) between 1 and 60),
  constraint gallery_folders_name_path_check check (position('/' in name) = 0 and position(chr(92) in name) = 0)
);

-- Folder names are unique without case sensitivity.
create unique index if not exists gallery_folders_name_lower_uidx
  on public.gallery_folders (lower(name));

-- Attach media to a folder. Existing records remain in the Unfiled/root area.
alter table public.gallery_images
  add column if not exists folder_id uuid references public.gallery_folders(id) on delete set null;

create index if not exists gallery_images_folder_id_idx
  on public.gallery_images (folder_id);

alter table public.gallery_folders enable row level security;
grant select, insert, update, delete on public.gallery_folders to authenticated;
revoke all on public.gallery_folders from anon;

-- Replace only policies owned by this Gallery folder migration.
drop policy if exists "rkb_gallery_folders_super_admin_read" on public.gallery_folders;
drop policy if exists "rkb_gallery_folders_super_admin_insert" on public.gallery_folders;
drop policy if exists "rkb_gallery_folders_super_admin_update" on public.gallery_folders;
drop policy if exists "rkb_gallery_folders_super_admin_delete" on public.gallery_folders;

create policy "rkb_gallery_folders_super_admin_read"
on public.gallery_folders for select to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and lower(p.role::text) = 'super_admin'
  )
);

create policy "rkb_gallery_folders_super_admin_insert"
on public.gallery_folders for insert to authenticated
with check (
  created_by = auth.uid()
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and lower(p.role::text) = 'super_admin'
  )
);

create policy "rkb_gallery_folders_super_admin_update"
on public.gallery_folders for update to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and lower(p.role::text) = 'super_admin'
  )
)
with check (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and lower(p.role::text) = 'super_admin'
  )
);

create policy "rkb_gallery_folders_super_admin_delete"
on public.gallery_folders for delete to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and lower(p.role::text) = 'super_admin'
  )
);

-- Storage policy from the previous Gallery media migration remains valid:
-- uploaded paths are <auth.uid>/<folder_uuid>/<filename>, so the first
-- storage.foldername(name) segment is still the Super Admin's user ID.
