-- RK BlogSphere: persist the selected website logo across refreshes and visitors.
-- Run this file once in Supabase Dashboard -> SQL Editor -> New query.

-- 1) Create/repair a dedicated PUBLIC bucket for site-branding assets.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'rk-website-assets',
  'rk-website-assets',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']::text[]
)
on conflict (id) do update set
  public = true,
  file_size_limit = 2097152,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public visitors can read assets in this dedicated logo bucket.
drop policy if exists "rkb_site_logo_public_read" on storage.objects;
create policy "rkb_site_logo_public_read"
on storage.objects for select
to public
using (bucket_id = 'rk-website-assets');

-- Only Super Admins can add, replace, or remove site-branding assets.
drop policy if exists "rkb_site_logo_super_admin_insert" on storage.objects;
create policy "rkb_site_logo_super_admin_insert"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'rk-website-assets'
  and exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and lower(p.role::text) = 'super_admin'
  )
);

drop policy if exists "rkb_site_logo_super_admin_update" on storage.objects;
create policy "rkb_site_logo_super_admin_update"
on storage.objects for update
to authenticated
using (
  bucket_id = 'rk-website-assets'
  and exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and lower(p.role::text) = 'super_admin'
  )
)
with check (
  bucket_id = 'rk-website-assets'
  and exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and lower(p.role::text) = 'super_admin'
  )
);

drop policy if exists "rkb_site_logo_super_admin_delete" on storage.objects;
create policy "rkb_site_logo_super_admin_delete"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'rk-website-assets'
  and exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and lower(p.role::text) = 'super_admin'
  )
);

-- 2) Expose only the current logo URL to public pages.
-- This avoids granting visitors SELECT access to the full site_settings table.
create or replace function public.get_public_site_logo()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select nullif(btrim(to_jsonb(s) ->> 'value'), '')
  from public.site_settings as s
  where s.key::text = 'site_logo_url'
  limit 1;
$$;

revoke all on function public.get_public_site_logo() from public;
grant execute on function public.get_public_site_logo() to anon, authenticated;

-- 3) Confirm the function returns the currently saved value (NULL is normal
-- before the first logo upload).
select public.get_public_site_logo() as saved_site_logo_url;
