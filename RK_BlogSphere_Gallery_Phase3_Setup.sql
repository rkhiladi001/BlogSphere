-- RK BlogSphere Gallery Phase 3
-- Privacy, role permissions, expiring share links, downloads, likes, comments and view stats.
-- Idempotent migration. Keeps existing gallery_items, gallery_folders and Storage objects.

begin;

-- 1) Extend existing media records without removing Phase 1/2 fields.
alter table public.gallery_items
  add column if not exists visibility text not null default 'private',
  add column if not exists allow_download boolean not null default true,
  add column if not exists comments_enabled boolean not null default true,
  add column if not exists share_expires_at timestamptz;

-- Retain old Phase 2 share links by mapping them to link-only shared content.
update public.gallery_items
set visibility = case when coalesce(is_public,false) then 'shared' else 'private' end
where visibility is null
   or (visibility = 'private' and coalesce(is_public,false));

alter table public.gallery_items
  drop constraint if exists gallery_items_visibility_check;
alter table public.gallery_items
  add constraint gallery_items_visibility_check
  check (visibility in ('private','shared','public'));

create index if not exists gallery_items_visibility_idx
  on public.gallery_items(visibility, created_at desc);
create index if not exists gallery_items_uploaded_by_idx
  on public.gallery_items(uploaded_by, created_at desc);
create index if not exists gallery_items_share_expiry_idx
  on public.gallery_items(share_expires_at)
  where share_expires_at is not null;

-- 2) Current role helpers. The website keeps its existing six-role model.
create or replace function public.rkb_gallery_can_manage()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(coalesce(p.role::text,'')) in ('editor','admin','super_admin')
  );
$$;

create or replace function public.rkb_gallery_can_upload()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(coalesce(p.role::text,'')) in ('contributor','author','editor','admin','super_admin')
  );
$$;

create or replace function public.rkb_gallery_can_manage_item(p_item_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.gallery_items g
    where g.id = p_item_id
      and (g.uploaded_by = auth.uid() or public.rkb_gallery_can_manage())
  );
$$;

create or replace function public.rkb_gallery_item_accessible(p_item_id uuid, p_share_token text default null)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.gallery_items g
    where g.id = p_item_id
      and (
        (auth.uid() is not null and (g.uploaded_by = auth.uid() or public.rkb_gallery_can_manage()))
        or (g.visibility = 'public' and (g.share_expires_at is null or g.share_expires_at > now()))
        or (
          g.visibility = 'shared'
          and p_share_token is not null
          and g.share_token = p_share_token
          and coalesce(g.is_public,false)
          and (g.share_expires_at is null or g.share_expires_at > now())
        )
      )
  );
$$;

revoke all on function public.rkb_gallery_can_manage() from public;
revoke all on function public.rkb_gallery_can_upload() from public;
revoke all on function public.rkb_gallery_can_manage_item(uuid) from public;
revoke all on function public.rkb_gallery_item_accessible(uuid,text) from public;
grant execute on function public.rkb_gallery_can_manage() to authenticated;
grant execute on function public.rkb_gallery_can_upload() to authenticated;
grant execute on function public.rkb_gallery_can_manage_item(uuid) to authenticated;
grant execute on function public.rkb_gallery_item_accessible(uuid,text) to anon, authenticated;

-- 3) Engagement tables. Direct client table access is intentionally blocked; use RPCs below.
create table if not exists public.gallery_likes (
  item_id uuid not null references public.gallery_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (item_id, user_id)
);

create table if not exists public.gallery_comments (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.gallery_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  status text not null default 'pending' check (status in ('pending','approved','hidden','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gallery_views (
  id bigserial primary key,
  item_id uuid not null references public.gallery_items(id) on delete cascade,
  viewer_id uuid references auth.users(id) on delete set null,
  source text not null default 'library' check (source in ('library','share')),
  viewed_at timestamptz not null default now()
);

create index if not exists gallery_likes_item_idx on public.gallery_likes(item_id);
create index if not exists gallery_comments_item_status_idx on public.gallery_comments(item_id,status,created_at desc);
create index if not exists gallery_views_item_idx on public.gallery_views(item_id,viewed_at desc);

alter table public.gallery_likes enable row level security;
alter table public.gallery_comments enable row level security;
alter table public.gallery_views enable row level security;
revoke all on public.gallery_likes from anon, authenticated;
revoke all on public.gallery_comments from anon, authenticated;
revoke all on public.gallery_views from anon, authenticated;

-- 4) Restrict Gallery rows according to owner/role/privacy.
alter table public.gallery_items enable row level security;
revoke all on public.gallery_items from anon;
grant select, insert, delete on public.gallery_items to authenticated;
grant update (title, description, folder_id, visibility, is_public, share_token,
              share_expires_at, allow_download, comments_enabled)
  on public.gallery_items to authenticated;

drop policy if exists rkb_gallery_items_read on public.gallery_items;
create policy rkb_gallery_items_read
on public.gallery_items for select to authenticated
using (
  uploaded_by = auth.uid()
  or public.rkb_gallery_can_manage()
  or (visibility = 'public' and (share_expires_at is null or share_expires_at > now()))
);

drop policy if exists rkb_gallery_items_insert on public.gallery_items;
create policy rkb_gallery_items_insert
on public.gallery_items for insert to authenticated
with check (
  uploaded_by = auth.uid()
  and public.rkb_gallery_can_upload()
  and storage_bucket = 'gallery-media'
  and (storage_path like auth.uid()::text || '/%')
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

-- Existing folders remain readable to signed-in users; folder creation/deletion stays manager-only.
alter table public.gallery_folders enable row level security;

-- 5) Keep Storage private. Owners and media managers may read their permitted files;
-- anonymous visitors can only obtain files for a currently-shared item via its token.
create or replace function public.rkb_gallery_is_shared_object(p_bucket text,p_path text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.gallery_items g
    where g.storage_bucket = p_bucket
      and g.storage_path = p_path
      and coalesce(g.is_public,false)
      and g.share_token is not null
      and g.visibility in ('shared','public')
      and (g.share_expires_at is null or g.share_expires_at > now())
  );
$$;
revoke all on function public.rkb_gallery_is_shared_object(text,text) from public;
grant execute on function public.rkb_gallery_is_shared_object(text,text) to anon,authenticated;

drop policy if exists rkb_gallery_media_authenticated_read on storage.objects;
create policy rkb_gallery_media_authenticated_read
on storage.objects for select to authenticated
using (
  (bucket_id = 'gallery-media' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.rkb_gallery_can_manage()
    or public.rkb_gallery_is_shared_object(bucket_id,name)
  ))
  or (bucket_id = 'gallery-images' and auth.uid() is not null)
);

drop policy if exists rkb_gallery_media_shared_read on storage.objects;
create policy rkb_gallery_media_shared_read
on storage.objects for select to anon,authenticated
using (
  bucket_id in ('gallery-media','gallery-images')
  and public.rkb_gallery_is_shared_object(bucket_id,name)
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
  bucket_id = 'gallery-media'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.rkb_gallery_can_manage()
  )
);

-- 6) Public share lookup returns only one active shared item, never a listing.
create or replace function public.get_rkb_gallery_shared_item(p_share_token text)
returns jsonb
language sql stable security definer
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
    'created_at',g.created_at,
    'allow_download',g.allow_download,
    'comments_enabled',g.comments_enabled,
    'visibility',g.visibility
  )
  from public.gallery_items g
  where g.share_token = p_share_token
    and coalesce(g.is_public,false)
    and g.visibility in ('shared','public')
    and (g.share_expires_at is null or g.share_expires_at > now())
  limit 1;
$$;
revoke all on function public.get_rkb_gallery_shared_item(text) from public;
grant execute on function public.get_rkb_gallery_shared_item(text) to anon,authenticated;

-- Internal helper used only by the security-definer RPCs.
create or replace function public.rkb_gallery_assert_access(p_item_id uuid,p_share_token text default null)
returns void
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not public.rkb_gallery_item_accessible(p_item_id,p_share_token) then
    raise exception 'You do not have permission to access this Gallery item.' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.rkb_gallery_assert_access(uuid,text) from public;

-- 7) Engagement summary (counts + approved comments; authors see their own pending comments;
-- editors/admins can see pending comments for moderation).
create or replace function public.get_rkb_gallery_engagement(p_item_id uuid,p_share_token text default null)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  v_comments jsonb;
  v_liked boolean := false;
  v_manager boolean := false;
begin
  perform public.rkb_gallery_assert_access(p_item_id,p_share_token);
  v_manager := public.rkb_gallery_can_manage();
  if auth.uid() is not null then
    select exists(select 1 from public.gallery_likes l where l.item_id=p_item_id and l.user_id=auth.uid()) into v_liked;
  end if;
  select coalesce(jsonb_agg(x.comment_json order by x.created_at desc),'[]'::jsonb)
  into v_comments
  from (
    select c.created_at,
      jsonb_build_object(
        'id',c.id,
        'body',c.body,
        'status',c.status,
        'created_at',c.created_at,
        'user_id',c.user_id,
        'author_name',coalesce(nullif(p.full_name,''),nullif(p.username,''),'Member')
      ) as comment_json
    from public.gallery_comments c
    left join public.profiles p on p.id=c.user_id
    where c.item_id=p_item_id
      and (c.status='approved' or c.user_id=auth.uid() or (v_manager and c.status='pending'))
    order by c.created_at desc
    limit 50
  ) x;
  return jsonb_build_object(
    'likes_count',(select count(*) from public.gallery_likes where item_id=p_item_id),
    'comments_count',(select count(*) from public.gallery_comments where item_id=p_item_id and status='approved'),
    'views_count',(select count(*) from public.gallery_views where item_id=p_item_id),
    'liked_by_me',v_liked,
    'comments',v_comments
  );
end;
$$;
revoke all on function public.get_rkb_gallery_engagement(uuid,text) from public;
grant execute on function public.get_rkb_gallery_engagement(uuid,text) to anon,authenticated;

-- 8) Record one viewer event. A user ID is recorded only for signed-in viewers.
create or replace function public.record_rkb_gallery_view(p_item_id uuid,p_share_token text default null)
returns bigint
language plpgsql security definer
set search_path = public
as $$
declare v_count bigint;
begin
  perform public.rkb_gallery_assert_access(p_item_id,p_share_token);
  insert into public.gallery_views(item_id,viewer_id,source)
  values(p_item_id,auth.uid(),case when p_share_token is null then 'library' else 'share' end);
  select count(*) into v_count from public.gallery_views where item_id=p_item_id;
  return v_count;
end;
$$;
revoke all on function public.record_rkb_gallery_view(uuid,text) from public;
grant execute on function public.record_rkb_gallery_view(uuid,text) to anon,authenticated;

-- 9) Authenticated users can like/unlike any item they can access.
create or replace function public.toggle_rkb_gallery_like(p_item_id uuid,p_share_token text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare v_liked boolean;
begin
  if auth.uid() is null then raise exception 'Sign in to like this content.' using errcode='28000'; end if;
  perform public.rkb_gallery_assert_access(p_item_id,p_share_token);
  if exists(select 1 from public.gallery_likes where item_id=p_item_id and user_id=auth.uid()) then
    delete from public.gallery_likes where item_id=p_item_id and user_id=auth.uid();
    v_liked := false;
  else
    insert into public.gallery_likes(item_id,user_id) values(p_item_id,auth.uid()) on conflict do nothing;
    v_liked := true;
  end if;
  return jsonb_build_object('liked',v_liked,'likes_count',(select count(*) from public.gallery_likes where item_id=p_item_id));
end;
$$;
revoke all on function public.toggle_rkb_gallery_like(uuid,text) from public;
grant execute on function public.toggle_rkb_gallery_like(uuid,text) to anon,authenticated;

-- 10) Comments are queued for approval; owner sees their pending comments.
create or replace function public.add_rkb_gallery_comment(p_item_id uuid,p_share_token text,p_body text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare v_id uuid; v_enabled boolean;
begin
  if auth.uid() is null then raise exception 'Sign in to comment.' using errcode='28000'; end if;
  perform public.rkb_gallery_assert_access(p_item_id,p_share_token);
  select comments_enabled into v_enabled from public.gallery_items where id=p_item_id;
  if not coalesce(v_enabled,true) then raise exception 'Comments are disabled for this content.'; end if;
  if char_length(trim(coalesce(p_body,''))) not between 1 and 1000 then
    raise exception 'Comment must contain 1 to 1000 characters.';
  end if;
  insert into public.gallery_comments(item_id,user_id,body,status)
  values(p_item_id,auth.uid(),trim(p_body),'pending')
  returning id into v_id;
  return jsonb_build_object('id',v_id,'status','pending');
end;
$$;
revoke all on function public.add_rkb_gallery_comment(uuid,text,text) from public;
grant execute on function public.add_rkb_gallery_comment(uuid,text,text) to anon,authenticated;

-- 11) Moderation and comment removal.
create or replace function public.moderate_rkb_gallery_comment(p_comment_id uuid,p_status text)
returns boolean
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.rkb_gallery_can_manage() then raise exception 'Editor/Admin permission required.' using errcode='42501'; end if;
  if p_status is null or p_status not in ('approved','hidden','rejected') then raise exception 'Invalid moderation status.'; end if;
  update public.gallery_comments set status=p_status,updated_at=now() where id=p_comment_id;
  return found;
end;
$$;
revoke all on function public.moderate_rkb_gallery_comment(uuid,text) from public;
grant execute on function public.moderate_rkb_gallery_comment(uuid,text) to authenticated;

create or replace function public.delete_rkb_gallery_comment(p_comment_id uuid)
returns boolean
language plpgsql security definer
set search_path = public
as $$
declare v_owner uuid; v_item uuid;
begin
  select user_id,item_id into v_owner,v_item from public.gallery_comments where id=p_comment_id;
  if v_owner is null then return false; end if;
  if v_owner <> auth.uid() and not public.rkb_gallery_can_manage() then
    raise exception 'You cannot delete this comment.' using errcode='42501';
  end if;
  delete from public.gallery_comments where id=p_comment_id;
  return true;
end;
$$;
revoke all on function public.delete_rkb_gallery_comment(uuid) from public;
grant execute on function public.delete_rkb_gallery_comment(uuid) to authenticated;

-- 12) Refresh PostgREST schema cache.
notify pgrst, 'reload schema';

commit;
