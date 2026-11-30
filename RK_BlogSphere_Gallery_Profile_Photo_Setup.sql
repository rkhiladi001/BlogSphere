-- RK BlogSphere: independent image Gallery + profile photo upload
-- Run this SQL once in Supabase Dashboard > SQL Editor.
-- Do NOT place a service_role key in any website file.


-- ------------------------------------------------------------
-- 0) Profile photo URL column + safe self-profile update
-- ------------------------------------------------------------
alter table public.profiles
  add column if not exists avatar_url text;

grant update on public.profiles to authenticated;

drop policy if exists "rkb_profiles_update_own" on public.profiles;
create policy "rkb_profiles_update_own"
on public.profiles for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

-- Prevent users from changing their own role through the profile update policy.
create or replace function public.rkb_guard_profile_role_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and not exists (
       select 1 from public.profiles p
       where p.id = auth.uid()
         and lower(p.role::text) = 'super_admin'
     ) then
    raise exception 'Only a Super Admin can change user roles.';
  end if;
  return new;
end;
$$;

drop trigger if exists rkb_guard_profile_role_change on public.profiles;
create trigger rkb_guard_profile_role_change
before update of role on public.profiles
for each row execute function public.rkb_guard_profile_role_change();

-- ------------------------------------------------------------
-- 1) Storage buckets
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-photos',
  'profile-photos',
  true,
  5242880,
  array['image/jpeg','image/png','image/webp','image/gif']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gallery-images',
  'gallery-images',
  false,
  8388608,
  array['image/jpeg','image/png','image/webp','image/gif']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 8388608,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

-- ------------------------------------------------------------
-- 2) Profile photo storage policies
-- A user may upload/update/delete files only inside their own UID folder.
-- Photos are public so they can appear in profile/header avatars.
-- ------------------------------------------------------------
drop policy if exists "rkb_profile_photos_public_read" on storage.objects;
create policy "rkb_profile_photos_public_read"
on storage.objects for select to anon, authenticated
using (bucket_id = 'profile-photos');

drop policy if exists "rkb_profile_photos_upload_own" on storage.objects;
create policy "rkb_profile_photos_upload_own"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'profile-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "rkb_profile_photos_update_own" on storage.objects;
create policy "rkb_profile_photos_update_own"
on storage.objects for update to authenticated
using (
  bucket_id = 'profile-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'profile-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "rkb_profile_photos_delete_own" on storage.objects;
create policy "rkb_profile_photos_delete_own"
on storage.objects for delete to authenticated
using (
  bucket_id = 'profile-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- ------------------------------------------------------------
-- 3) Independent gallery metadata table
-- This table stores image file metadata only. It has no post/article relation.
-- ------------------------------------------------------------
create table if not exists public.gallery_images (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  storage_path text not null unique,
  image_url text not null,
  mime_type text not null,
  file_size bigint not null default 0,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint gallery_images_image_mime_check
    check (mime_type in ('image/jpeg','image/png','image/webp','image/gif')),
  constraint gallery_images_file_size_check
    check (file_size > 0 and file_size <= 8388608)
);

create index if not exists gallery_images_created_at_idx
  on public.gallery_images (created_at desc);

alter table public.gallery_images enable row level security;
revoke all on public.gallery_images from anon;
grant select, insert, delete on public.gallery_images to authenticated;

-- Gallery metadata and private images are available only to signed-in users.
drop policy if exists "rkb_gallery_images_public_read" on public.gallery_images;
drop policy if exists "rkb_gallery_images_authenticated_read" on public.gallery_images;
create policy "rkb_gallery_images_authenticated_read"
on public.gallery_images for select to authenticated
using (auth.uid() is not null);

-- Only Editor, Admin and Super Admin can add/delete Gallery items.
drop policy if exists "rkb_gallery_images_editor_upload" on public.gallery_images;
create policy "rkb_gallery_images_editor_upload"
on public.gallery_images for insert to authenticated
with check (
  uploaded_by = auth.uid()
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(p.role::text) in ('editor','admin','super_admin')
  )
);

drop policy if exists "rkb_gallery_images_editor_delete" on public.gallery_images;
create policy "rkb_gallery_images_editor_delete"
on public.gallery_images for delete to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(p.role::text) in ('editor','admin','super_admin')
  )
);

-- ------------------------------------------------------------
-- 4) Gallery image storage policies
-- Private image files can only be previewed/downloaded by signed-in users.
-- Upload/delete restricted by role.
-- ------------------------------------------------------------
drop policy if exists "rkb_gallery_storage_public_read" on storage.objects;
drop policy if exists "rkb_gallery_storage_authenticated_read" on storage.objects;
create policy "rkb_gallery_storage_authenticated_read"
on storage.objects for select to authenticated
using (bucket_id = 'gallery-images' and auth.uid() is not null);

drop policy if exists "rkb_gallery_storage_editor_upload" on storage.objects;
create policy "rkb_gallery_storage_editor_upload"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'gallery-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(p.role::text) in ('editor','admin','super_admin')
  )
);

drop policy if exists "rkb_gallery_storage_editor_delete" on storage.objects;
create policy "rkb_gallery_storage_editor_delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'gallery-images'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(p.role::text) in ('editor','admin','super_admin')
  )
);

-- Notes:
-- 1) This SQL does not modify profiles.role or your existing profile-table RLS policies.
-- 2) The profile page saves the uploaded public URL in profiles.avatar_url.
-- 3) If profiles.avatar_url cannot be updated, review the existing own-profile UPDATE
--    policy without allowing users to update their own role.
-- 4) Gallery is a private image library; users sign in to preview/download.
-- 5) Gallery is independent: it reads gallery_images only and never reads posts/articles.
