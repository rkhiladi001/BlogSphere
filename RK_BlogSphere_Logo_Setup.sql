-- RK BlogSphere: website logo upload + safe public logo delivery.
-- Run once in Supabase Dashboard > SQL Editor as the project owner.
-- This is additive and does not expose the full site_settings table.

-- 1) Dedicated public bucket for the one site-wide brand logo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'rk-website-assets',
  'rk-website-assets',
  true,
  2097152,
  array['image/png','image/jpeg','image/webp','image/svg+xml']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 2097152,
  allowed_mime_types = excluded.allowed_mime_types;

-- 2) Public read: only files in the dedicated logo bucket.
drop policy if exists "rkb_website_logo_public_read" on storage.objects;
create policy "rkb_website_logo_public_read"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'rk-website-assets');

-- 3) Only Super Admin accounts may upload/replace/delete logo files.
drop policy if exists "rkb_website_logo_super_admin_insert" on storage.objects;
create policy "rkb_website_logo_super_admin_insert"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'rk-website-assets'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(p.role::text) = 'super_admin'
  )
);

drop policy if exists "rkb_website_logo_super_admin_update" on storage.objects;
create policy "rkb_website_logo_super_admin_update"
on storage.objects for update
to authenticated
using (
  bucket_id = 'rk-website-assets'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(p.role::text) = 'super_admin'
  )
)
with check (
  bucket_id = 'rk-website-assets'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(p.role::text) = 'super_admin'
  )
);

drop policy if exists "rkb_website_logo_super_admin_delete" on storage.objects;
create policy "rkb_website_logo_super_admin_delete"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'rk-website-assets'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(p.role::text) = 'super_admin'
  )
);

-- 4) Public-safe RPC: return only the URL for the public site logo.
create or replace function public.get_public_site_logo()
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  stored_value jsonb;
  logo_url text;
begin
  execute 'select pg_catalog.to_jsonb(value) from public.site_settings where key = $1 limit 1'
    into stored_value
    using 'site_logo_url';

  if stored_value is null then
    return null;
  end if;

  if pg_catalog.jsonb_typeof(stored_value) = 'string' then
    logo_url := stored_value #>> '{}';
  else
    logo_url := stored_value::text;
  end if;

  if logo_url is null or logo_url !~ '^https://[^[:space:]]+$' then
    return null;
  end if;

  return left(logo_url, 2000);
end;
$$;

revoke all on function public.get_public_site_logo() from public;
grant execute on function public.get_public_site_logo() to anon, authenticated;
