-- RK BlogSphere: Automatic Permanent Username (Derived from Full Name) & Username Login Lookup
-- Run this once in Supabase Dashboard -> SQL Editor -> New Query

create or replace function public.rkb_generate_unique_username(p_full_name text, p_email text, p_exclude_id uuid default null)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_base text;
  v_candidate text;
  v_suffix int := 0;
begin
  v_base := lower(regexp_replace(coalesce(nullif(trim(p_full_name), ''), split_part(coalesce(p_email, ''), '@', 1), 'user'), '[^a-z0-9]+', '', 'g'));
  if length(v_base) < 3 then
    v_base := v_base || 'user';
  end if;
  v_base := left(v_base, 20);
  v_candidate := v_base;

  while exists (
    select 1 from public.profiles
    where lower(username) = lower(v_candidate)
      and (p_exclude_id is null or id <> p_exclude_id)
  ) loop
    v_suffix := v_suffix + 1;
    v_candidate := left(v_base, 16) || (1000 + floor(random() * 8999)::int)::text;
    exit when v_suffix > 50;
  end loop;

  return v_candidate;
end;
$$;

create or replace function public.rkb_enforce_permanent_username()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'INSERT' then
    new.username := public.rkb_generate_unique_username(new.full_name, new.email, new.id);
    return new;
  elsif tg_op = 'UPDATE' then
    if old.username is not null and trim(old.username) <> '' then
      new.username := old.username;
    else
      new.username := public.rkb_generate_unique_username(new.full_name, new.email, new.id);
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

update public.profiles
set username = public.rkb_generate_unique_username(full_name, email, id)
where username is null or trim(username) = '';

create unique index if not exists idx_profiles_username_unique_lower
  on public.profiles (lower(username))
  where username is not null and trim(username) <> '';

create or replace function public.rkb_resolve_login_email(p_identifier text)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_clean text := lower(trim(coalesce(p_identifier, '')));
  v_email text;
begin
  if v_clean = '' then
    return null;
  end if;

  if position('@' in v_clean) > 0 then
    return v_clean;
  end if;

  select lower(trim(email)) into v_email
  from public.profiles
  where lower(trim(username)) = v_clean
    and coalesce(is_active, true) = true
  limit 1;

  return v_email;
end;
$$;

revoke all on function public.rkb_resolve_login_email(text) from public;
grant execute on function public.rkb_resolve_login_email(text) to anon, authenticated;
