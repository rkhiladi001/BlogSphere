-- RK BlogSphere Gallery Phase 4: analytics, archive, recycle bin and audit trail
-- Additive migration. Does not remove media or change non-Gallery tables.
begin;

alter table public.gallery_items
  add column if not exists deleted_at timestamptz,
  add column if not exists archived_at timestamptz;

create index if not exists gallery_items_active_idx
  on public.gallery_items(created_at desc) where deleted_at is null and archived_at is null;
create index if not exists gallery_items_trash_idx
  on public.gallery_items(deleted_at desc) where deleted_at is not null;
create index if not exists gallery_items_archive_idx
  on public.gallery_items(archived_at desc) where archived_at is not null;

grant update (deleted_at, archived_at) on public.gallery_items to authenticated;

-- Replace the active-library read rule; managers can also inspect deleted items for restoration.
drop policy if exists rkb_gallery_items_read on public.gallery_items;
create policy rkb_gallery_items_read on public.gallery_items for select to authenticated
using (
  (deleted_at is null and (
    uploaded_by = auth.uid()
    or public.rkb_gallery_can_manage()
    or (visibility = 'public' and (share_expires_at is null or share_expires_at > now()))
  ))
  or (deleted_at is not null and public.rkb_gallery_can_manage())
);

create table if not exists public.gallery_activity_log (
  id bigserial primary key,
  item_id uuid references public.gallery_items(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('archive','restore','trash','restore_from_trash','permanent_delete')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists gallery_activity_log_created_idx on public.gallery_activity_log(created_at desc);
alter table public.gallery_activity_log enable row level security;
revoke all on public.gallery_activity_log from anon, authenticated;

create or replace function public.rkb_gallery_log_activity(p_item_id uuid,p_action text,p_details jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or not public.rkb_gallery_can_manage_item(p_item_id) then
    raise exception 'Not authorized to manage this Gallery item';
  end if;
  if p_action not in ('archive','restore','trash','restore_from_trash','permanent_delete') then
    raise exception 'Invalid Gallery activity';
  end if;
  insert into public.gallery_activity_log(item_id,actor_id,action,details)
  values(p_item_id,auth.uid(),p_action,coalesce(p_details,'{}'::jsonb));
end; $$;
revoke all on function public.rkb_gallery_log_activity(uuid,text,jsonb) from public;
grant execute on function public.rkb_gallery_log_activity(uuid,text,jsonb) to authenticated;

-- Analytics are calculated from existing Gallery tables; no duplicate counters are stored.
create or replace function public.rkb_gallery_admin_analytics()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
  if not public.rkb_gallery_can_manage() then raise exception 'Gallery manager access required'; end if;
  select jsonb_build_object(
    'active_items',(select count(*) from public.gallery_items where deleted_at is null and archived_at is null),
    'trashed_items',(select count(*) from public.gallery_items where deleted_at is not null),
    'archived_items',(select count(*) from public.gallery_items where archived_at is not null and deleted_at is null),
    'total_views',(select count(*) from public.gallery_views),
    'total_likes',(select count(*) from public.gallery_likes),
    'total_comments',(select count(*) from public.gallery_comments),
    'storage_bytes',(select coalesce(sum(file_size),0) from public.gallery_items where deleted_at is null and archived_at is null),
    'by_type',(select coalesce(jsonb_object_agg(media_kind,n), '{}'::jsonb) from (select media_kind,count(*) n from public.gallery_items where deleted_at is null and archived_at is null group by media_kind) t)
  ) into result;
  return result;
end; $$;
revoke all on function public.rkb_gallery_admin_analytics() from public;
grant execute on function public.rkb_gallery_admin_analytics() to authenticated;

-- Log soft-delete/restore operations performed by the Gallery UI.
create or replace function public.rkb_gallery_track_soft_delete()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if old.deleted_at is distinct from new.deleted_at then
    insert into public.gallery_activity_log(item_id,actor_id,action)
    values(new.id,auth.uid(),case when new.deleted_at is null then 'restore_from_trash' else 'trash' end);
  end if;
  if old.archived_at is distinct from new.archived_at then
    insert into public.gallery_activity_log(item_id,actor_id,action)
    values(new.id,auth.uid(),case when new.archived_at is null then 'restore' else 'archive' end);
  end if;
  return new;
end; $$;
drop trigger if exists rkb_gallery_track_soft_delete on public.gallery_items;
create trigger rkb_gallery_track_soft_delete before update of deleted_at,archived_at on public.gallery_items
for each row execute function public.rkb_gallery_track_soft_delete();

commit;

notify pgrst, 'reload schema';
