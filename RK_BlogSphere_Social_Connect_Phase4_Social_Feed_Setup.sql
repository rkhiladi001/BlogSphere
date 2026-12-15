-- RK BlogSphere Social Connect Phase 4: text feed, likes and comments
-- Additive migration. Does not alter existing BlogSphere tables.
create table if not exists public.social_posts (
 id uuid primary key default gen_random_uuid(),
 author_id uuid not null references public.social_profiles(id) on delete cascade,
 body text not null check (char_length(trim(body)) between 1 and 3000),
 visibility text not null default 'profile' check (visibility in ('profile','public','followers')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.social_post_likes (
 post_id uuid not null references public.social_posts(id) on delete cascade,
 user_id uuid not null references public.social_profiles(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(post_id,user_id)
);
create table if not exists public.social_post_comments (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.social_posts(id) on delete cascade,
 user_id uuid not null references public.social_profiles(id) on delete cascade,
 body text not null check (char_length(trim(body)) between 1 and 1000),
 created_at timestamptz not null default now()
);
create index if not exists social_posts_created_idx on public.social_posts(created_at desc);
create index if not exists social_posts_author_idx on public.social_posts(author_id,created_at desc);
create index if not exists social_comments_post_idx on public.social_post_comments(post_id,created_at);
create or replace function public.social_can_view_post(p_author uuid,p_visibility text)
returns boolean language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and (
  p_author=auth.uid() or p_visibility='public' or
  (p_visibility='followers' and exists(select 1 from public.social_follows f where f.follower_id=auth.uid() and f.following_id=p_author and f.status='accepted')) or
  (p_visibility='profile' and (exists(select 1 from public.social_profiles sp where sp.id=p_author and sp.visibility='public') or exists(select 1 from public.social_follows f where f.follower_id=auth.uid() and f.following_id=p_author and f.status='accepted')))
 );
$$;
alter table public.social_posts enable row level security;
alter table public.social_post_likes enable row level security;
alter table public.social_post_comments enable row level security;
drop policy if exists "social posts readable by audience" on public.social_posts;
create policy "social posts readable by audience" on public.social_posts for select to authenticated using (public.social_can_view_post(author_id,visibility));
drop policy if exists "users create own social posts" on public.social_posts;
create policy "users create own social posts" on public.social_posts for insert to authenticated with check (author_id=auth.uid());
drop policy if exists "authors update own social posts" on public.social_posts;
create policy "authors update own social posts" on public.social_posts for update to authenticated using(author_id=auth.uid()) with check(author_id=auth.uid());
drop policy if exists "authors delete own social posts" on public.social_posts;
create policy "authors delete own social posts" on public.social_posts for delete to authenticated using(author_id=auth.uid());
drop policy if exists "likes visible with post" on public.social_post_likes;
create policy "likes visible with post" on public.social_post_likes for select to authenticated using(exists(select 1 from public.social_posts p where p.id=post_id and public.social_can_view_post(p.author_id,p.visibility)));
drop policy if exists "users like visible posts" on public.social_post_likes;
create policy "users like visible posts" on public.social_post_likes for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.social_posts p where p.id=post_id and public.social_can_view_post(p.author_id,p.visibility)));
drop policy if exists "users unlike own likes" on public.social_post_likes;
create policy "users unlike own likes" on public.social_post_likes for delete to authenticated using(user_id=auth.uid());
drop policy if exists "comments visible with post" on public.social_post_comments;
create policy "comments visible with post" on public.social_post_comments for select to authenticated using(exists(select 1 from public.social_posts p where p.id=post_id and public.social_can_view_post(p.author_id,p.visibility)));
drop policy if exists "users comment on visible posts" on public.social_post_comments;
create policy "users comment on visible posts" on public.social_post_comments for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.social_posts p where p.id=post_id and public.social_can_view_post(p.author_id,p.visibility)));
drop policy if exists "users delete own comments" on public.social_post_comments;
create policy "users delete own comments" on public.social_post_comments for delete to authenticated using(user_id=auth.uid());
grant select,insert,update,delete on public.social_posts to authenticated;
grant select,insert,delete on public.social_post_likes to authenticated;
grant select,insert,delete on public.social_post_comments to authenticated;
