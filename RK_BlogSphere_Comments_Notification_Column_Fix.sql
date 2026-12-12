-- RK BlogSphere comment notification trigger compatibility fix
-- Run this after the earlier script failed on comments.is_hidden.
-- It removes the incompatible trigger/function and recreates an INSERT-only trigger.

drop trigger if exists rkb_comments_create_notifications on public.comments;
drop function if exists public.rkb_create_comment_notifications();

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
create trigger rkb_comments_create_notifications
  after insert on public.comments
  for each row execute function public.rkb_create_comment_notifications();
