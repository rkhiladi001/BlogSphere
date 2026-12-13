-- Run this once in Supabase SQL Editor so logged-out & non-admin visitors also see Ads, Footer Cards & Themes
create or replace function public.get_public_site_ads()
returns jsonb
language sql
security definer
set search_path = pg_catalog, public
as $$
  select coalesce(
    (select value::jsonb from public.site_settings where key = 'site_ads' limit 1),
    '[]'::jsonb
  );
$$;

revoke all on function public.get_public_site_ads() from public;
grant execute on function public.get_public_site_ads() to anon, authenticated;
