-- RK BlogSphere Gallery: Super Admin-only access + safe share links.
-- Run after Gallery Phase 1-4 SQL migrations. Additive and data-preserving.
-- The standalone Gallery library is restricted to Super Admin. Existing valid
-- share-token viewer pages continue to work for content intentionally shared.

begin;

-- 1) Central role gate. All Gallery management rights now require super_admin.
create or replace function public.rkb_gallery_can_manage()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and lower(coalesce(p.role::text, '')) = 'super_admin'
  );
$$;

create or replace function public.rkb_gallery_can_upload()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.rkb_gallery_can_manage();
$$;

create or replace function public.rkb_gallery_can_manage_item(p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.rkb_gallery_can_manage()
     and exists (select 1 from public.gallery_items g where g.id = p_item_id);
$$;

-- Access to the private Gallery is Super Admin-only. Public/shared items remain
-- available only through the existing public flag + valid share token flow.
create or replace function public.rkb_gallery_item_accessible(
  p_item_id uuid,
  p_share_token text default null
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.gallery_items g
    where g.id = p_item_id
      and g.deleted_at is null
      and g.archived_at is null
      and (
        public.rkb_gallery_can_manage()
        or (
          g.visibility = 'public'
          and coalesce(g.is_public, false)
          and (g.share_expires_at is null or g.share_expires_at > now())
        )
        or (
          g.visibility = 'shared'
          and p_share_token is not null
          and g.share_token = p_share_token
          and coalesce(g.is_public, false)
          and (g.share_expires_at is null or g.share_expires_at > now())
        )
      )
  );
$$;

revoke all on function public.rkb_gallery_can_manage() from public;
revoke all on function public.rkb_gallery_can_upload() from public;
revoke all on function public.rkb_gallery_can_manage_item(uuid) from public;
revoke all on function public.rkb_gallery_item_accessible(uuid,text) from public;
-- can_manage is safe for anon to call from the Storage gate: it returns false
-- whenever auth.uid() is null and exposes no profile fields.
grant execute on function public.rkb_gallery_can_manage() to anon, authenticated;
grant execute on function public.rkb_gallery_can_upload() to authenticated;
grant execute on function public.rkb_gallery_can_manage_item(uuid) to authenticated;
grant execute on function public.rkb_gallery_item_accessible(uuid,text) to anon, authenticated;

-- 2) Private media-object helper used by the signed-link viewer.
create or replace function public.rkb_gallery_is_shared_object(p_bucket text, p_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.gallery_items g
    where g.storage_bucket = p_bucket
      and g.storage_path = p_path
      and coalesce(g.is_public, false)
      and g.share_token is not null
      and g.visibility in ('shared', 'public')
      and (g.share_expires_at is null or g.share_expires_at > now())
      and g.deleted_at is null
      and g.archived_at is null
  );
$$;
revoke all on function public.rkb_gallery_is_shared_object(text,text) from public;
grant execute on function public.rkb_gallery_is_shared_object(text,text) to anon, authenticated;

-- Only active media can be resolved through a share token.
create or replace function public.get_rkb_gallery_shared_item(p_share_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', g.id,
    'title', g.title,
    'description', g.description,
    'file_name', g.file_name,
    'storage_bucket', g.storage_bucket,
    'storage_path', g.storage_path,
    'mime_type', g.mime_type,
    'media_kind', g.media_kind,
    'file_size', g.file_size,
    'created_at', g.created_at,
    'allow_download', g.allow_download,
    'comments_enabled', g.comments_enabled,
    'visibility', g.visibility
  )
  from public.gallery_items g
  where g.share_token = p_share_token
    and coalesce(g.is_public, false)
    and g.visibility in ('shared', 'public')
    and (g.share_expires_at is null or g.share_expires_at > now())
    and g.deleted_at is null
    and g.archived_at is null
  limit 1;
$$;
revoke all on function public.get_rkb_gallery_shared_item(text) from public;
grant execute on function public.get_rkb_gallery_shared_item(text) to anon, authenticated;

-- 3) Gallery tables: deny all direct listing and management to every other role.
alter table public.gallery_items enable row level security;
alter table public.gallery_folders enable row level security;

revoke all on public.gallery_items from anon;
revoke all on public.gallery_folders from anon;
grant select, insert, delete on public.gallery_items to authenticated;
grant update (title, description, folder_id, visibility, is_public, share_token,
              share_expires_at, allow_download, comments_enabled, deleted_at, archived_at)
  on public.gallery_items to authenticated;
grant select, insert, update, delete on public.gallery_folders to authenticated;

-- Keep the Gallery's established CRUD policies but tighten their role checks.
drop policy if exists rkb_gallery_items_read on public.gallery_items;
create policy rkb_gallery_items_read
  on public.gallery_items for select to authenticated
  using (public.rkb_gallery_can_manage());

drop policy if exists rkb_gallery_items_insert on public.gallery_items;
create policy rkb_gallery_items_insert
  on public.gallery_items for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and public.rkb_gallery_can_upload()
    and storage_bucket = 'gallery-media'
    and storage_path like auth.uid()::text || '/%'
  );

drop policy if exists rkb_gallery_items_update on public.gallery_items;
drop policy if exists rkb_gallery_items_share_update on public.gallery_items;
create policy rkb_gallery_items_update
  on public.gallery_items for update to authenticated
  using (public.rkb_gallery_can_manage_item(id))
  with check (public.rkb_gallery_can_manage_item(id));

drop policy if exists rkb_gallery_items_delete on public.gallery_items;
create policy rkb_gallery_items_delete
  on public.gallery_items for delete to authenticated
  using (public.rkb_gallery_can_manage_item(id));

-- Restrictive gates also protect against any older permissive Gallery policies.
drop policy if exists rkb_gallery_super_admin_gate on public.gallery_items;
create policy rkb_gallery_super_admin_gate
  on public.gallery_items as restrictive for all to authenticated
  using (public.rkb_gallery_can_manage())
  with check (public.rkb_gallery_can_manage());

drop policy if exists rkb_gallery_folders_read on public.gallery_folders;
create policy rkb_gallery_folders_read
  on public.gallery_folders for select to authenticated
  using (public.rkb_gallery_can_manage());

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

drop policy if exists rkb_gallery_folders_super_admin_gate on public.gallery_folders;
create policy rkb_gallery_folders_super_admin_gate
  on public.gallery_folders as restrictive for all to authenticated
  using (public.rkb_gallery_can_manage())
  with check (public.rkb_gallery_can_manage());

-- 4) Storage policies: private files are Super Admin-only. Existing shared links
-- can still request a signed URL for one active shared item, never a directory.
drop policy if exists rkb_gallery_media_authenticated_read on storage.objects;
create policy rkb_gallery_media_authenticated_read
  on storage.objects for select to authenticated
  using (
    bucket_id in ('gallery-media', 'gallery-images')
    and public.rkb_gallery_can_manage()
  );

drop policy if exists rkb_gallery_media_shared_read on storage.objects;
create policy rkb_gallery_media_shared_read
  on storage.objects for select to anon, authenticated
  using (
    bucket_id in ('gallery-media', 'gallery-images')
    and public.rkb_gallery_is_shared_object(bucket_id, name)
  );

drop policy if exists rkb_gallery_media_upload on storage.objects;
create policy rkb_gallery_media_upload
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'gallery-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.rkb_gallery_can_upload()
  );

drop policy if exists rkb_gallery_media_delete on storage.objects;
create policy rkb_gallery_media_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('gallery-media', 'gallery-images')
    and public.rkb_gallery_can_manage()
  );

-- Restrictive storage guard closes any legacy permissive policy that might
-- otherwise expose private Gallery objects to normal signed-in roles.
drop policy if exists rkb_gallery_super_admin_storage_gate on storage.objects;
create policy rkb_gallery_super_admin_storage_gate
  on storage.objects as restrictive for all to public
  using (
    bucket_id not in ('gallery-media', 'gallery-images')
    or (auth.uid() is not null and public.rkb_gallery_can_manage())
    or public.rkb_gallery_is_shared_object(bucket_id, name)
  )
  with check (
    bucket_id not in ('gallery-media', 'gallery-images')
    or (auth.uid() is not null and public.rkb_gallery_can_manage())
  );

-- 5) Rebuild the Gallery active-items partial index used by the small pages.
create index if not exists gallery_items_super_admin_active_page_idx
  on public.gallery_items(created_at desc, id)
  where deleted_at is null and archived_at is null;

notify pgrst, 'reload schema';

commit;
