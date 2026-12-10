-- RK BlogSphere advertisement media upload + public image/video delivery.
-- Run once in Supabase SQL Editor as the project owner.
-- This is additive: it creates a dedicated storage bucket and narrowly scoped policies.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'rk-ad-media',
  'rk-ad-media',
  true,
  52428800,
  array['image/png','image/jpeg','image/webp','image/gif','image/avif','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 52428800,
  allowed_mime_types = excluded.allowed_mime_types;

-- Visitors may view published media; only Super Admins may upload or delete it.
drop policy if exists "rkb_ad_media_public_read" on storage.objects;
create policy "rkb_ad_media_public_read"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'rk-ad-media');

drop policy if exists "rkb_ad_media_super_admin_upload" on storage.objects;
create policy "rkb_ad_media_super_admin_upload"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'rk-ad-media'
  and public.current_user_role() = 'super_admin'
);

drop policy if exists "rkb_ad_media_super_admin_delete" on storage.objects;
create policy "rkb_ad_media_super_admin_delete"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'rk-ad-media'
  and public.current_user_role() = 'super_admin'
);

-- Return only safe public advertisement fields, never all site settings.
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

  return coalesce(
    (
      select jsonb_agg(safe_ad order by ordinality)
      from (
        select ordinality,
          case
            when item->>'type' = 'image'
              and coalesce(item->>'image_url', '') ~ '^https://[^[:space:]]+$'
            then jsonb_build_object(
              'id', left(coalesce(item->>'id', ''), 80),
              'title', left(coalesce(item->>'title', 'Sponsored'), 100),
              'placement', item->>'placement',
              'type', 'image', 'enabled', true,
              'image_url', left(item->>'image_url', 2000),
              'target_url', case when coalesce(item->>'target_url', '') ~ '^https?://[^[:space:]]+$' then left(item->>'target_url', 2000) else '' end,
              'alt', left(coalesce(item->>'alt', item->>'title', 'Sponsored advertisement'), 140)
            )
            when item->>'type' = 'video'
              and coalesce(item->>'media_url', '') ~ '^https://[^[:space:]]+$'
            then jsonb_build_object(
              'id', left(coalesce(item->>'id', ''), 80),
              'title', left(coalesce(item->>'title', 'Sponsored'), 100),
              'placement', item->>'placement',
              'type', 'video', 'enabled', true,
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
              'placement', item->>'placement',
              'type', 'adsense', 'enabled', true,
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
    ),
    '[]'::jsonb
  );
end;
$$;

revoke all on function public.get_public_site_ads() from public;
grant execute on function public.get_public_site_ads() to anon, authenticated;
