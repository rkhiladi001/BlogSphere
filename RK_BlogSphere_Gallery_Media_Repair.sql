-- RK BlogSphere Gallery repair / multi-format media migration
-- Run in Supabase SQL Editor. Existing gallery_images rows and Storage objects are NOT deleted.
-- Gallery page/upload remains Super Admin only; signed-in access is retained for metadata/storage reads by existing policies.

create table if not exists public.gallery_images (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  storage_path text not null unique,
  image_url text not null,
  mime_type text not null,
  file_size bigint not null default 0,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.gallery_images add column if not exists bucket_id text not null default 'gallery-images';
alter table public.gallery_images enable row level security;
grant select, insert, delete on public.gallery_images to authenticated;
revoke all on public.gallery_images from anon;

alter table public.gallery_images drop constraint if exists gallery_images_image_mime_check;
alter table public.gallery_images drop constraint if exists gallery_images_mime_type_check;
alter table public.gallery_images drop constraint if exists gallery_images_file_size_check;
alter table public.gallery_images
  add constraint gallery_images_mime_type_check check (mime_type in (
    'image/jpeg','image/png','image/webp','image/gif',
    'video/mp4','video/webm','video/quicktime',
    'audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/mp4',
    'application/pdf'
  ));
alter table public.gallery_images
  add constraint gallery_images_file_size_check check (file_size >= 0 and file_size <= 52428800);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gallery-images','gallery-images',false,52428800,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime','audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/mp4','application/pdf']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = excluded.allowed_mime_types;

-- Preserve all existing records; only replace the Gallery-specific policies.
drop policy if exists "rkb_gallery_images_public_read" on public.gallery_images;
drop policy if exists "rkb_gallery_images_authenticated_read" on public.gallery_images;
drop policy if exists "rkb_gallery_images_editor_upload" on public.gallery_images;
drop policy if exists "rkb_gallery_images_editor_delete" on public.gallery_images;
drop policy if exists "rkb_gallery_images_super_admin_upload" on public.gallery_images;
drop policy if exists "rkb_gallery_images_super_admin_delete" on public.gallery_images;
create policy "rkb_gallery_images_authenticated_read"
on public.gallery_images for select to authenticated
using (
  exists (select 1 from public.profiles p where p.id = auth.uid() and lower(p.role::text) = 'super_admin')
);
create policy "rkb_gallery_images_super_admin_upload"
on public.gallery_images for insert to authenticated
with check (
  uploaded_by = auth.uid()
  and exists (select 1 from public.profiles p where p.id = auth.uid() and lower(p.role::text) = 'super_admin')
);
create policy "rkb_gallery_images_super_admin_delete"
on public.gallery_images for delete to authenticated
using (
  exists (select 1 from public.profiles p where p.id = auth.uid() and lower(p.role::text) = 'super_admin')
);

-- Private files can be read by authenticated users, while upload/delete is Super Admin-only.
drop policy if exists "rkb_gallery_storage_public_read" on storage.objects;
drop policy if exists "rkb_gallery_storage_authenticated_read" on storage.objects;
drop policy if exists "rkb_gallery_storage_editor_upload" on storage.objects;
drop policy if exists "rkb_gallery_storage_editor_delete" on storage.objects;
drop policy if exists "rkb_gallery_storage_super_admin_upload" on storage.objects;
drop policy if exists "rkb_gallery_storage_super_admin_delete" on storage.objects;
create policy "rkb_gallery_storage_authenticated_read"
on storage.objects for select to authenticated
using (
  bucket_id = 'gallery-images'
  and exists (select 1 from public.profiles p where p.id = auth.uid() and lower(p.role::text) = 'super_admin')
);
create policy "rkb_gallery_storage_super_admin_upload"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'gallery-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (select 1 from public.profiles p where p.id = auth.uid() and lower(p.role::text) = 'super_admin')
);
create policy "rkb_gallery_storage_super_admin_delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'gallery-images'
  and exists (select 1 from public.profiles p where p.id = auth.uid() and lower(p.role::text) = 'super_admin')
);

create index if not exists gallery_images_created_at_idx on public.gallery_images (created_at desc);

-- Legacy rows are retained. The updated Gallery script will try storage_path first,
-- then existing direct image_url/file_url/public_url fields for old uploads.
