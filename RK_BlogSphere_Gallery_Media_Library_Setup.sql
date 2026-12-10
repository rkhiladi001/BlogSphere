-- RK BlogSphere: Gallery Media Library (images, video, audio, PDF, folders and public share links)
-- Run once in Supabase Dashboard > SQL Editor. Keeps the old gallery_images table/bucket intact.

create table if not exists public.gallery_folders (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 60),
  section text not null default 'general' check (section in ('images','videos','audio','pdfs','general')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists gallery_folders_name_section_uidx
  on public.gallery_folders (lower(name), section);

create table if not exists public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  file_name text not null,
  storage_bucket text not null default 'gallery-media' check (storage_bucket in ('gallery-media','gallery-images')),
  storage_path text not null,
  mime_type text not null,
  media_kind text not null check (media_kind in ('image','video','audio','pdf')),
  file_size bigint not null default 0 check (file_size >= 0 and file_size <= 52428800),
  folder_id uuid references public.gallery_folders(id) on delete set null,
  uploaded_by uuid references auth.users(id) on delete set null,
  is_public boolean not null default false,
  share_token text unique,
  created_at timestamptz not null default now(),
  unique (storage_bucket, storage_path),
  constraint gallery_items_media_mime_check check (
    mime_type in (
      'image/jpeg','image/png','image/webp','image/gif','image/avif',
      'video/mp4','video/webm','video/quicktime',
      'audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','audio/x-wav','audio/ogg','audio/webm','audio/aac',
      'application/pdf'
    )
  )
);

create index if not exists gallery_items_created_at_idx on public.gallery_items(created_at desc);
create index if not exists gallery_items_folder_id_idx on public.gallery_items(folder_id);
create index if not exists gallery_items_media_kind_idx on public.gallery_items(media_kind);
create index if not exists gallery_items_share_token_idx on public.gallery_items(share_token) where is_public = true;

-- Preserve existing uploaded images without moving or deleting their Storage objects.
do $$
begin
  if to_regclass('public.gallery_images') is not null then
    insert into public.gallery_items (title,file_name,storage_bucket,storage_path,mime_type,media_kind,file_size,uploaded_by,created_at)
    select left(coalesce(nullif(trim(file_name),''),'Gallery image'),120),file_name,'gallery-images',storage_path,
           case when mime_type in ('image/jpeg','image/png','image/webp','image/gif') then mime_type else 'image/jpeg' end,
           'image',coalesce(file_size,0),uploaded_by,created_at
    from public.gallery_images
    where storage_path is not null
    on conflict (storage_bucket,storage_path) do nothing;
  end if;
end $$;

-- Private media bucket; browser uploads are restricted by MIME and size.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values (
  'gallery-media','gallery-media',false,52428800,
  array[
    'image/jpeg','image/png','image/webp','image/gif','image/avif',
    'video/mp4','video/webm','video/quicktime',
    'audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','audio/x-wav','audio/ogg','audio/webm','audio/aac',
    'application/pdf'
  ]
)
on conflict (id) do update set public=false,file_size_limit=52428800,allowed_mime_types=excluded.allowed_mime_types;

create or replace function public.rkb_gallery_can_manage()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(coalesce(p.role::text,'')) in ('editor','admin','super_admin')
  );
$$;
revoke all on function public.rkb_gallery_can_manage() from public;
grant execute on function public.rkb_gallery_can_manage() to authenticated;

-- Used by Storage RLS to allow only public-shared media to be signed by visitors.
create or replace function public.rkb_gallery_is_shared_object(p_bucket text,p_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.gallery_items g
    where g.storage_bucket = p_bucket
      and g.storage_path = p_path
      and g.is_public = true
      and g.share_token is not null
  );
$$;
revoke all on function public.rkb_gallery_is_shared_object(text,text) from public;
grant execute on function public.rkb_gallery_is_shared_object(text,text) to anon,authenticated;

alter table public.gallery_folders enable row level security;
alter table public.gallery_items enable row level security;
revoke all on public.gallery_folders from anon;
revoke all on public.gallery_items from anon;
grant select,insert,update,delete on public.gallery_folders to authenticated;
grant select,insert,delete on public.gallery_items to authenticated;
grant update (is_public,share_token) on public.gallery_items to authenticated;

drop policy if exists rkb_gallery_folders_read on public.gallery_folders;
create policy rkb_gallery_folders_read on public.gallery_folders for select to authenticated using (auth.uid() is not null);
drop policy if exists rkb_gallery_folders_insert on public.gallery_folders;
create policy rkb_gallery_folders_insert on public.gallery_folders for insert to authenticated with check (created_by = auth.uid() and public.rkb_gallery_can_manage());
drop policy if exists rkb_gallery_folders_update on public.gallery_folders;
create policy rkb_gallery_folders_update on public.gallery_folders for update to authenticated using (public.rkb_gallery_can_manage()) with check (public.rkb_gallery_can_manage());
drop policy if exists rkb_gallery_folders_delete on public.gallery_folders;
create policy rkb_gallery_folders_delete on public.gallery_folders for delete to authenticated using (public.rkb_gallery_can_manage());

drop policy if exists rkb_gallery_items_read on public.gallery_items;
create policy rkb_gallery_items_read on public.gallery_items for select to authenticated using (auth.uid() is not null);
drop policy if exists rkb_gallery_items_insert on public.gallery_items;
create policy rkb_gallery_items_insert on public.gallery_items for insert to authenticated with check (uploaded_by = auth.uid() and public.rkb_gallery_can_manage());
drop policy if exists rkb_gallery_items_delete on public.gallery_items;
create policy rkb_gallery_items_delete on public.gallery_items for delete to authenticated using (public.rkb_gallery_can_manage());
drop policy if exists rkb_gallery_items_share_update on public.gallery_items;
create policy rkb_gallery_items_share_update on public.gallery_items for update to authenticated using (auth.uid() is not null) with check (auth.uid() is not null);

-- A token reveals only the matching item. Anonymous clients cannot list gallery_items.
create or replace function public.get_rkb_gallery_shared_item(p_share_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id',g.id,
    'title',g.title,
    'description',g.description,
    'file_name',g.file_name,
    'storage_bucket',g.storage_bucket,
    'storage_path',g.storage_path,
    'mime_type',g.mime_type,
    'media_kind',g.media_kind,
    'file_size',g.file_size,
    'created_at',g.created_at
  )
  from public.gallery_items g
  where g.is_public = true
    and g.share_token = p_share_token
  limit 1;
$$;
revoke all on function public.get_rkb_gallery_shared_item(text) from public;
grant execute on function public.get_rkb_gallery_shared_item(text) to anon,authenticated;

-- Existing private images continue working for signed-in users. Anonymous Storage access
-- is allowed only when the object has an active share token in gallery_items.
drop policy if exists rkb_gallery_media_authenticated_read on storage.objects;
create policy rkb_gallery_media_authenticated_read on storage.objects for select to authenticated
using (bucket_id in ('gallery-media','gallery-images') and auth.uid() is not null);
drop policy if exists rkb_gallery_media_shared_read on storage.objects;
create policy rkb_gallery_media_shared_read on storage.objects for select to anon,authenticated
using (bucket_id in ('gallery-media','gallery-images') and public.rkb_gallery_is_shared_object(bucket_id,name));

drop policy if exists rkb_gallery_media_upload on storage.objects;
create policy rkb_gallery_media_upload on storage.objects for insert to authenticated
with check (
  bucket_id = 'gallery-media'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.rkb_gallery_can_manage()
);
drop policy if exists rkb_gallery_media_delete on storage.objects;
create policy rkb_gallery_media_delete on storage.objects for delete to authenticated
using (bucket_id = 'gallery-media' and public.rkb_gallery_can_manage());

-- Optional old bucket cleanup is intentionally not performed. Existing gallery images remain intact.
