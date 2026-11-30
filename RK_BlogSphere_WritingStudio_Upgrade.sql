-- RK BlogSphere Writing Studio upgrade. Run in Supabase SQL Editor.
-- This is additive; it does not replace existing posts or RLS policies.
alter table public.posts add column if not exists subtitle text;
alter table public.posts add column if not exists focus_keyword text;
alter table public.posts add column if not exists slug text;
alter table public.posts add column if not exists canonical_url text;
alter table public.posts add column if not exists tags text[] default '{}'::text[];
alter table public.posts add column if not exists language text default 'English';
alter table public.posts add column if not exists allow_comments boolean default true;
alter table public.posts add column if not exists is_featured boolean default false;
alter table public.posts add column if not exists noindex boolean default false;
create index if not exists posts_slug_idx on public.posts(slug);

create table if not exists public.article_versions (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.posts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 version_data jsonb not null,
 created_at timestamptz not null default now()
);
create index if not exists article_versions_post_created_idx on public.article_versions(post_id,created_at desc);
alter table public.article_versions enable row level security;
revoke all on public.article_versions from anon;
grant select,insert on public.article_versions to authenticated;
drop policy if exists "article versions owner or privileged read" on public.article_versions;
create policy "article versions owner or privileged read" on public.article_versions for select to authenticated using (
 user_id=auth.uid() or exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('editor','admin','super_admin'))
);
drop policy if exists "article versions owner insert" on public.article_versions;
create policy "article versions owner insert" on public.article_versions for insert to authenticated with check (
 user_id=auth.uid() and exists(select 1 from public.posts post where post.id=post_id and post.author_id=auth.uid())
);

-- Featured/editorial image upload bucket. If bucket exists, this safely reasserts public setting.
insert into storage.buckets(id,name,public) values('blog-images','blog-images',true) on conflict(id) do update set public=true;
drop policy if exists "blog images authenticated upload" on storage.objects;
create policy "blog images authenticated upload" on storage.objects for insert to authenticated with check (
 bucket_id='blog-images' and (storage.foldername(name))[1]=auth.uid()::text
);
drop policy if exists "blog images public read" on storage.objects;
create policy "blog images public read" on storage.objects for select to public using (bucket_id='blog-images');
