-- RK BlogSphere: 4-Digit MPIN App Lock & Sensitive Action Security
-- Run this once in Supabase Dashboard -> SQL Editor -> New Query

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.user_mpin_security (
  user_id uuid primary key references auth.users(id) on delete cascade,
  mpin_salt text not null,
  mpin_hash text not null,
  is_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.user_mpin_security enable row level security;

drop policy if exists "rkb_mpin_own_select" on public.user_mpin_security;
create policy "rkb_mpin_own_select"
  on public.user_mpin_security for select to authenticated
  using (user_id = auth.uid());

create or replace function public.rkb_set_user_mpin(p_mpin text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_salt text;
  v_hash text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if p_mpin !~ '^[0-9]{4}$' then
    raise exception 'MPIN must be exactly 4 digits';
  end if;

  v_salt := encode(gen_random_bytes(16), 'hex');
  v_hash := encode(digest(v_salt || ':' || v_uid::text || ':' || p_mpin, 'sha256'), 'hex');

  insert into public.user_mpin_security (user_id, mpin_salt, mpin_hash, is_enabled, updated_at)
  values (v_uid, v_salt, v_hash, true, now())
  on conflict (user_id) do update
    set mpin_salt = excluded.mpin_salt,
        mpin_hash = excluded.mpin_hash,
        is_enabled = true,
        updated_at = now();

  return true;
end;
$$;

create or replace function public.rkb_verify_user_mpin(p_mpin text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.user_mpin_security%rowtype;
  v_calc text;
begin
  if v_uid is null or p_mpin !~ '^[0-9]{4}$' then
    return false;
  end if;

  select * into v_row from public.user_mpin_security where user_id = v_uid and is_enabled = true;
  if not found then
    return false;
  end if;

  v_calc := encode(digest(v_row.mpin_salt || ':' || v_uid::text || ':' || p_mpin, 'sha256'), 'hex');
  return v_calc = v_row.mpin_hash;
end;
$$;

create or replace function public.rkb_disable_user_mpin()
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  update public.user_mpin_security
  set is_enabled = false, updated_at = now()
  where user_id = auth.uid();
  return true;
end;
$$;

revoke all on function public.rkb_set_user_mpin(text) from public, anon;
revoke all on function public.rkb_verify_user_mpin(text) from public, anon;
revoke all on function public.rkb_disable_user_mpin() from public, anon;
grant execute on function public.rkb_set_user_mpin(text) to authenticated;
grant execute on function public.rkb_verify_user_mpin(text) to authenticated;
grant execute on function public.rkb_disable_user_mpin() to authenticated;
