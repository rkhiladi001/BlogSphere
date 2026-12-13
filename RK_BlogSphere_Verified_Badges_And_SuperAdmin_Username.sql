-- RK BlogSphere: Verified Badges (Green Round Tick for Super Admin, Black Round Tick for Staff Panels)
-- & Super Admin Changeable Username Policy
-- Run this once in Supabase Dashboard -> SQL Editor -> New Query

alter table public.profiles
  add column if not exists verified_badge text not null default 'none';

-- Super Admin gets 'green' verified tick
update public.profiles
set verified_badge = 'green'
where lower(trim(coalesce(role, ''))) in ('super_admin', 'superadmin');

-- Non-user panel accounts (contributor, author, editor, admin) get 'black' verified tick by default
update public.profiles
set verified_badge = 'black'
where lower(trim(coalesce(role, ''))) in ('contributor', 'author', 'editor', 'admin')
  and (verified_badge is null or verified_badge = 'none');

-- Regular user / reader accounts remain 'none'
update public.profiles
set verified_badge = 'none'
where lower(trim(coalesce(role, 'reader'))) in ('user', 'reader');

-- Trigger: Super Admin can change username; all other roles keep permanent auto-assigned username
create or replace function public.rkb_enforce_permanent_username()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_role text := lower(trim(coalesce(new.role, 'reader')));
begin
  if tg_op = 'INSERT' then
    if new.username is null or trim(new.username) = '' then
      new.username := public.rkb_generate_unique_username(new.full_name, new.email, new.id);
    else
      new.username := lower(regexp_replace(trim(new.username), '[^a-zA-Z0-9_]+', '', 'g'));
    end if;

    if v_role in ('super_admin', 'superadmin') then
      new.verified_badge := 'green';
    elsif v_role in ('contributor', 'author', 'editor', 'admin') then
      if new.verified_badge is null or new.verified_badge = 'none' then
        new.verified_badge := 'black';
      end if;
    else
      new.verified_badge := 'none';
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    if v_role in ('super_admin', 'superadmin') then
      if new.username is null or trim(new.username) = '' then
        new.username := coalesce(nullif(trim(old.username), ''), public.rkb_generate_unique_username(new.full_name, new.email, new.id));
      else
        new.username := lower(regexp_replace(trim(new.username), '[^a-zA-Z0-9_]+', '', 'g'));
      end if;
      new.verified_badge := 'green';
    else
      if old.username is not null and trim(old.username) <> '' then
        new.username := old.username;
      else
        new.username := public.rkb_generate_unique_username(new.full_name, new.email, new.id);
      end if;

      if v_role in ('contributor', 'author', 'editor', 'admin') then
        if new.verified_badge not in ('black', 'none') then
          new.verified_badge := 'black';
        elsif lower(trim(coalesce(old.role, 'reader'))) in ('user', 'reader') and new.verified_badge = 'none' then
          new.verified_badge := 'black';
        end if;
      else
        new.verified_badge := 'none';
      end if;
    end if;
    return new;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_rkb_permanent_username on public.profiles;
create trigger trg_rkb_permanent_username
before insert or update on public.profiles
for each row execute function public.rkb_enforce_permanent_username();
