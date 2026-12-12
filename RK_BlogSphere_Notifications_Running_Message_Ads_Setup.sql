-- RK BlogSphere: Website Notifications + Public Running Message + Public Ads
-- Additive setup for the existing Supabase project.
-- Run once in Supabase SQL Editor as the project owner / postgres role.
-- Does not alter posts, profiles, site_settings, or existing role values.

begin;

-- -----------------------------------------------------------------------------
-- 1) Notifications used by the header bell and My Account page
-- -----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text,
  post_id uuid,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- Safely fill any expected columns that may be absent in an older installation.
alter table public.notifications add column if not exists user_id uuid;
alter table public.notifications add column if not exists title text;
alter table public.notifications add column if not exists message text;
alter table public.notifications add column if not exists post_id uuid;
alter table public.notifications add column if not exists is_read boolean default false;
alter table public.notifications add column if not exists created_at timestamptz default now();

create index if not exists rkb_notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon;
grant select, update on public.notifications to authenticated;

drop policy if exists rkb_notifications_select_own on public.notifications;
create policy rkb_notifications_select_own
  on public.notifications for select to authenticated
  using (user_id = auth.uid());

drop policy if exists rkb_notifications_update_own on public.notifications;
create policy rkb_notifications_update_own
  on public.notifications for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Notify Editors/Admins when an article enters review, and notify its author
-- when the article is published or rejected.
create or replace function public.rkb_create_post_notifications()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_status text;
  v_old_status text;
  v_title text;
  v_post_message text;
begin
  v_status := lower(coalesce(new.status::text, ''));
  v_title := left(coalesce(new.title, 'Untitled article'), 180);

  if tg_op = 'UPDATE' then
    v_old_status := lower(coalesce(old.status::text, ''));
    if v_status = v_old_status then
      return new;
    end if;
  end if;

  if v_status = 'pending' then
    v_post_message := 'A new article is waiting for editorial review: ' || v_title;
    insert into public.notifications (user_id, title, message, post_id, is_read, created_at)
    select p.id, 'Article awaiting review', v_post_message, new.id, false, now()
    from public.profiles p
    where lower(replace(coalesce(p.role::text, ''), ' ', '_')) in ('editor','admin','super_admin','superadmin')
      and p.id is not null
      and (new.author_id is null or p.id <> new.author_id);
  elsif v_status in ('published', 'rejected') and new.author_id is not null then
    if v_status = 'published' then
      v_post_message := 'Your article "' || v_title || '" has been published on RK BlogSphere.';
      insert into public.notifications (user_id, title, message, post_id, is_read, created_at)
      values (new.author_id, 'Article published', v_post_message, new.id, false, now());
    else
      v_post_message := 'Your article "' || v_title || '" was not approved. Please check your dashboard for details.';
      insert into public.notifications (user_id, title, message, post_id, is_read, created_at)
      values (new.author_id, 'Article needs changes', v_post_message, new.id, false, now());
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.rkb_create_post_notifications() from public;

drop trigger if exists rkb_posts_create_notifications on public.posts;
create trigger rkb_posts_create_notifications
  after insert or update of status on public.posts
  for each row execute function public.rkb_create_post_notifications();

-- Notify Editors/Admins when a new comment is submitted.
-- This project schema does not guarantee a moderation column such as is_hidden,
-- so this trigger intentionally uses only the established comments fields.
create or replace function public.rkb_create_comment_notifications()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_post_title text;
  v_body text;
begin
  select left(coalesce(p.title, 'an article'), 160)
    into v_post_title
    from public.posts p
    where p.id = new.post_id;
  v_body := left(regexp_replace(coalesce(new.body::text, ''), '\s+', ' ', 'g'), 160);

  insert into public.notifications (user_id, title, message, post_id, is_read, created_at)
  select p.id, 'New comment for review',
    'A comment was submitted on "' || coalesce(v_post_title, 'an article') || '": ' || v_body,
    new.post_id, false, now()
  from public.profiles p
  where lower(replace(coalesce(p.role::text, ''), ' ', '_')) in ('editor','admin','super_admin','superadmin')
    and p.id is not null
    and (new.user_id is null or p.id <> new.user_id);

  return new;
end;
$$;

revoke all on function public.rkb_create_comment_notifications() from public;

drop trigger if exists rkb_comments_create_notifications on public.comments;
create trigger rkb_comments_create_notifications
  after insert on public.comments
  for each row execute function public.rkb_create_comment_notifications();

-- Enable realtime for the bell when the project's standard publication exists.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.notifications;
    exception when duplicate_object then
      null;
    end;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2) Public running message bar. Only the specific ticker setting is exposed.
-- -----------------------------------------------------------------------------
create or replace function public.get_public_header_ticker()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  stored_value jsonb;
begin
  execute 'select pg_catalog.to_jsonb(value) from public.site_settings where key = $1 limit 1'
    into stored_value
    using 'header_ticker_items';

  if stored_value is null then return '[]'::jsonb; end if;
  if pg_catalog.jsonb_typeof(stored_value) = 'string' then
    begin
      stored_value := (stored_value #>> '{}')::jsonb;
    exception when others then
      return '[]'::jsonb;
    end;
  end if;
  if pg_catalog.jsonb_typeof(stored_value) <> 'array' then return '[]'::jsonb; end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'text', left(item->>'text', 160),
        'url', case
          when coalesce(item->>'url', '') ~ '^https?://[^[:space:]]+$' then left(item->>'url', 1000)
          else ''
        end
      ) order by ordinality
    )
    from jsonb_array_elements(stored_value) with ordinality as x(item, ordinality)
    where jsonb_typeof(item) = 'object'
      and nullif(btrim(item->>'text'), '') is not null
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.get_public_header_ticker() from public;
grant execute on function public.get_public_header_ticker() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3) Public advertisements and optional image/video storage upload bucket.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'rk-ad-media', 'rk-ad-media', true, 52428800,
  array['image/png','image/jpeg','image/webp','image/gif','image/avif','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 52428800,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists rkb_ad_media_public_read on storage.objects;
create policy rkb_ad_media_public_read
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'rk-ad-media');

drop policy if exists rkb_ad_media_super_admin_upload on storage.objects;
create policy rkb_ad_media_super_admin_upload
  on storage.objects for insert to authenticated
  with check (bucket_id = 'rk-ad-media' and public.current_user_role() = 'super_admin');

drop policy if exists rkb_ad_media_super_admin_delete on storage.objects;
create policy rkb_ad_media_super_admin_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'rk-ad-media' and public.current_user_role() = 'super_admin');

create or replace function public.get_public_site_ads()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  stored_value jsonb;
begin
  execute 'select pg_catalog.to_jsonb(value) from public.site_settings where key = $1 limit 1'
    into stored_value
    using 'site_ads';

  if stored_value is null then return '[]'::jsonb; end if;
  if pg_catalog.jsonb_typeof(stored_value) = 'string' then
    begin
      stored_value := (stored_value #>> '{}')::jsonb;
    exception when others then
      return '[]'::jsonb;
    end;
  end if;
  if pg_catalog.jsonb_typeof(stored_value) <> 'array' then return '[]'::jsonb; end if;

  return coalesce((
    select jsonb_agg(safe_ad order by ordinality)
    from (
      select ordinality,
        case
          when item->>'type' = 'image'
            and coalesce(item->>'image_url', '') ~ '^https://[^[:space:]]+$'
          then jsonb_build_object(
            'id', left(coalesce(item->>'id', ''), 80),
            'title', left(coalesce(item->>'title', 'Sponsored'), 100),
            'placement', item->>'placement', 'type', 'image', 'enabled', true,
            'image_url', left(item->>'image_url', 2000),
            'target_url', case when coalesce(item->>'target_url', '') ~ '^https?://[^[:space:]]+$' then left(item->>'target_url', 2000) else '' end,
            'alt', left(coalesce(item->>'alt', item->>'title', 'Sponsored advertisement'), 140)
          )
          when item->>'type' = 'video'
            and coalesce(item->>'media_url', '') ~ '^https://[^[:space:]]+$'
          then jsonb_build_object(
            'id', left(coalesce(item->>'id', ''), 80),
            'title', left(coalesce(item->>'title', 'Sponsored'), 100),
            'placement', item->>'placement', 'type', 'video', 'enabled', true,
            'media_url', left(item->>'media_url', 2000),
            'target_url', case when coalesce(item->>'target_url', '') ~ '^https?://[^[:space:]]+$' then left(item->>'target_url', 2000) else '' end,
            'alt', left(coalesce(item->>'alt', item->>'title', 'Sponsored video advertisement'), 140)
          )
          when item->>'type' = 'adsense'
            and coalesce(item->>'adsense_client', '') ~ '^ca-pub-[0-9]{10,30}$'
            and coalesce(item->>'adsense_slot', '') ~ '^[0-9]{5,20}$'
          then jsonb_build_object(
            'id', left(coalesce(item->>'id', ''), 80),
            'title', left(coalesce(item->>'title', 'Sponsored'), 100),
            'placement', item->>'placement', 'type', 'adsense', 'enabled', true,
            'adsense_client', item->>'adsense_client',
            'adsense_slot', item->>'adsense_slot'
          )
          else null
        end as safe_ad
      from jsonb_array_elements(stored_value) with ordinality as x(item, ordinality)
      where jsonb_typeof(item) = 'object'
        and coalesce(item->'enabled', 'false'::jsonb) = 'true'::jsonb
        and coalesce(item->>'placement', '') in ('header','home','article','footer')
      order by ordinality
      limit 20
    ) validated
    where safe_ad is not null
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.get_public_site_ads() from public;
grant execute on function public.get_public_site_ads() to anon, authenticated;

commit;

-- Verification after running:
select public.get_public_header_ticker() as public_running_messages;
select public.get_public_site_ads() as public_ads;
select count(*) as notification_rows from public.notifications;
select id, name, public from storage.buckets where id = 'rk-ad-media';
