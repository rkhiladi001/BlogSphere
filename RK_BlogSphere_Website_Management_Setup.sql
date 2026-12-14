-- RK BLOGSPHERE Website Management Module
-- Run once in Supabase SQL Editor after the existing RK BLOGSPHERE schema.

create table if not exists public.website_management_versions (
  id uuid primary key default gen_random_uuid(),
  version_number bigint generated always as identity unique,
  configuration jsonb not null check (jsonb_typeof(configuration) = 'object'),
  status text not null check (status in ('draft','published','backup')),
  note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  published_by uuid references auth.users(id) on delete set null,
  published_at timestamptz
);

create index if not exists website_management_versions_status_created_idx
  on public.website_management_versions(status, created_at desc);

create table if not exists public.website_management_pages (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 90),
  summary text not null default '' check (char_length(summary) <= 300),
  content text not null check (char_length(content) between 1 and 30000),
  status text not null default 'draft' check (status in ('draft','published')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create index if not exists website_management_pages_status_updated_idx
  on public.website_management_pages(status, updated_at desc);

create or replace function public.rkb_is_super_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(replace(replace(p.role::text, '-', '_'), ' ', '_')) in ('super_admin','superadmin')
  );
$$;

revoke all on function public.rkb_is_super_admin() from public;
grant execute on function public.rkb_is_super_admin() to authenticated;

alter table public.website_management_versions enable row level security;
drop policy if exists "rkb_wm_versions_super_admin_all" on public.website_management_versions;
create policy "rkb_wm_versions_super_admin_all" on public.website_management_versions
  for all to authenticated using (public.rkb_is_super_admin()) with check (public.rkb_is_super_admin());

grant select, insert, update, delete on public.website_management_versions to authenticated;

alter table public.website_management_pages enable row level security;

drop policy if exists "rkb_wm_pages_public_read" on public.website_management_pages;
create policy "rkb_wm_pages_public_read" on public.website_management_pages
  for select to anon using (status = 'published');
drop policy if exists "rkb_wm_pages_authenticated_read" on public.website_management_pages;
create policy "rkb_wm_pages_authenticated_read" on public.website_management_pages
  for select to authenticated using (status = 'published' or public.rkb_is_super_admin());
drop policy if exists "rkb_wm_pages_super_admin_insert" on public.website_management_pages;
create policy "rkb_wm_pages_super_admin_insert" on public.website_management_pages
  for insert to authenticated with check (public.rkb_is_super_admin());
drop policy if exists "rkb_wm_pages_super_admin_update" on public.website_management_pages;
create policy "rkb_wm_pages_super_admin_update" on public.website_management_pages
  for update to authenticated using (public.rkb_is_super_admin()) with check (public.rkb_is_super_admin());
drop policy if exists "rkb_wm_pages_super_admin_delete" on public.website_management_pages;
create policy "rkb_wm_pages_super_admin_delete" on public.website_management_pages
  for delete to authenticated using (public.rkb_is_super_admin());

grant select on public.website_management_pages to anon, authenticated;
grant insert, update, delete on public.website_management_pages to authenticated;

create or replace function public.save_website_management_draft(p_config jsonb)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare new_id uuid;
begin
  if not public.rkb_is_super_admin() then raise exception 'Super Admin permission required'; end if;
  if p_config is null or jsonb_typeof(p_config) <> 'object' then raise exception 'Invalid website configuration'; end if;
  if length(coalesce(p_config->>'site_name','')) < 1 or length(p_config->>'site_name') > 100 then raise exception 'Invalid website name'; end if;
  if jsonb_typeof(coalesce(p_config->'menu_items','[]'::jsonb)) <> 'array' then raise exception 'Menu items must be an array'; end if;
  if jsonb_typeof(coalesce(p_config->'homepage_sections','[]'::jsonb)) <> 'array' then raise exception 'Homepage sections must be an array'; end if;
  update public.website_management_versions set status='backup'
    where status='draft' and created_by=auth.uid();
  insert into public.website_management_versions(configuration,status,note,created_by)
    values (p_config,'draft','Saved draft',auth.uid()) returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.publish_website_management_config(p_config jsonb, p_note text default null)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare new_id uuid;
       key_name text;
       key_value jsonb;
begin
  if not public.rkb_is_super_admin() then raise exception 'Super Admin permission required'; end if;
  if p_config is null or jsonb_typeof(p_config) <> 'object' then raise exception 'Invalid website configuration'; end if;
  if length(coalesce(p_config->>'site_name','')) < 1 or length(p_config->>'site_name') > 100 then raise exception 'Invalid website name'; end if;
  if jsonb_typeof(coalesce(p_config->'menu_items','[]'::jsonb)) <> 'array' then raise exception 'Menu items must be an array'; end if;
  if jsonb_typeof(coalesce(p_config->'homepage_sections','[]'::jsonb)) <> 'array' then raise exception 'Homepage sections must be an array'; end if;
  update public.website_management_versions set status='backup'
    where status='published';
  insert into public.website_management_versions(configuration,status,note,created_by,published_by,published_at)
    values (p_config,'published',left(coalesce(p_note,'Website configuration published'),250),auth.uid(),auth.uid(),now())
    returning id into new_id;

  for key_name, key_value in
    select x.key, p_config->x.key
    from (values
      ('site_name'),('site_description'),('header_color'),('footer_color'),
      ('background_color'),('text_color'),('primary_color'),('ui_theme'),
      ('menu_items'),('homepage_sections'),('seo_settings')
    ) as x(key)
  loop
    insert into public.site_settings(key,value) values (key_name,key_value)
    on conflict (key) do update set value=excluded.value;
  end loop;
  return new_id;
end;
$$;

create or replace function public.get_public_website_management_config()
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select configuration from public.website_management_versions
  where status='published'
  order by published_at desc nulls last, created_at desc
  limit 1;
$$;

create or replace function public.get_public_custom_page(p_slug text)
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select jsonb_build_object('title',title,'slug',slug,'summary',summary,'content',content,'published_at',published_at)
  from public.website_management_pages
  where slug = lower(p_slug) and status='published'
  limit 1;
$$;

revoke all on function public.save_website_management_draft(jsonb) from public;
revoke all on function public.publish_website_management_config(jsonb,text) from public;
revoke all on function public.get_public_website_management_config() from public;
revoke all on function public.get_public_custom_page(text) from public;
grant execute on function public.save_website_management_draft(jsonb) to authenticated;
grant execute on function public.publish_website_management_config(jsonb,text) to authenticated;
grant execute on function public.get_public_website_management_config() to anon, authenticated;
grant execute on function public.get_public_custom_page(text) to anon, authenticated;

-- Seed one published version from the site's current settings so the module
-- starts from the real live configuration rather than empty defaults.
do $$
declare cfg jsonb;
begin
  if not exists (select 1 from public.website_management_versions where status='published') then
    select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into cfg
    from public.site_settings
    where key in ('site_name','site_description','header_color','footer_color','background_color','text_color','primary_color','ui_theme','menu_items','homepage_sections','seo_settings');
    cfg := cfg || jsonb_build_object(
      'menu_items', coalesce(cfg->'menu_items','[]'::jsonb),
      'homepage_sections', coalesce(cfg->'homepage_sections','[]'::jsonb),
      'seo_settings', coalesce(cfg->'seo_settings','{}'::jsonb)
    );
    insert into public.website_management_versions(configuration,status,note,published_at)
      values (cfg,'published','Initial snapshot of current site settings',now());
  end if;
end;
$$;
