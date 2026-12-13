-- RK BlogSphere: Verification Tick System (Gold / Blue / Black / Green)
-- + Super Admin Changeable Username + User Request System (Username Change & Verification Tick)
-- Run this once in Supabase Dashboard -> SQL Editor -> New Query

-- 1. Add verification_badge column to profiles ('none', 'gold', 'blue', 'black', 'green')
alter table public.profiles
  add column if not exists verification_badge text not null default 'none';

-- Ensure all Super Admins permanently hold the 'gold' verification tick
update public.profiles
set verification_badge = 'gold'
where lower(trim(coalesce(role, ''))) in ('super_admin', 'superadmin');

-- 2. Trigger: Super Admin always keeps 'gold' badge & CAN change their username freely;
--    Non-Super Admin users keep permanent username unless changed via Super Admin approval RPC.
create or replace function public.rkb_enforce_permanent_username()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_is_super boolean := lower(trim(coalesce(new.role, ''))) in ('super_admin', 'superadmin');
begin
  if v_is_super then
    new.verification_badge := 'gold';
  end if;

  if tg_op = 'INSERT' then
    if new.username is null or trim(new.username) = '' then
      new.username := public.rkb_generate_unique_username(new.full_name, new.email, new.id);
    else
      new.username := lower(trim(new.username));
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    -- Allow Super Admin own account OR explicit approved session flag to update username
    if v_is_super or current_setting('rkb.allow_username_update', true) = '1' then
      if new.username is null or trim(new.username) = '' then
        new.username := old.username;
      else
        new.username := lower(trim(new.username));
      end if;
      return new;
    end if;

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

-- 3. Table for User Requests (Username Change Requests & Verification Tick Requests)
create table if not exists public.rkb_user_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_type text not null check (request_type in ('username_change', 'verification_tick')),
  requested_value text not null,
  reason text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'revoked')),
  admin_note text not null default '',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.rkb_user_requests enable row level security;

drop policy if exists "rkb_req_own_select" on public.rkb_user_requests;
create policy "rkb_req_own_select"
  on public.rkb_user_requests for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(trim(coalesce(p.role, ''))) in ('super_admin', 'superadmin')
    )
  );

drop policy if exists "rkb_req_own_insert" on public.rkb_user_requests;
create policy "rkb_req_own_insert"
  on public.rkb_user_requests for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');

drop policy if exists "rkb_req_super_admin_update" on public.rkb_user_requests;
create policy "rkb_req_super_admin_update"
  on public.rkb_user_requests for update to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(trim(coalesce(p.role, ''))) in ('super_admin', 'superadmin')
    )
  );

-- 4. RPC: Super Admin assigns or revokes verification badge ('none', 'gold', 'blue', 'black', 'green')
create or replace function public.rkb_admin_set_verification_badge(p_target_user_id uuid, p_badge text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_caller_role text;
  v_target_role text;
  v_clean_badge text := lower(trim(coalesce(p_badge, 'none')));
begin
  select lower(trim(coalesce(role, ''))) into v_caller_role from public.profiles where id = auth.uid();
  if v_caller_role not in ('super_admin', 'superadmin') then
    raise exception 'Super Admin permission required';
  end if;

  if v_clean_badge not in ('none', 'gold', 'blue', 'black', 'green') then
    raise exception 'Invalid verification badge color';
  end if;

  select lower(trim(coalesce(role, ''))) into v_target_role from public.profiles where id = p_target_user_id;
  if v_target_role in ('super_admin', 'superadmin') then
    v_clean_badge := 'gold'; -- Super Admin is permanently Gold verified
  end if;

  update public.profiles
  set verification_badge = v_clean_badge, updated_at = now()
  where id = p_target_user_id;

  return true;
end;
$$;

-- 5. RPC: Super Admin updates their own username OR approves/revokes a user request
create or replace function public.rkb_admin_update_username(p_target_user_id uuid, p_new_username text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_caller_role text;
  v_clean text := lower(trim(coalesce(p_new_username, '')));
begin
  select lower(trim(coalesce(role, ''))) into v_caller_role from public.profiles where id = auth.uid();
  if v_caller_role not in ('super_admin', 'superadmin') then
    raise exception 'Super Admin permission required';
  end if;

  if v_clean !~ '^[a-z0-9_]{3,30}$' then
    raise exception 'Username must be 3 to 30 lowercase letters, numbers, or underscores';
  end if;

  if exists (select 1 from public.profiles where lower(username) = v_clean and id <> p_target_user_id) then
    raise exception 'This username is already taken';
  end if;

  perform set_config('rkb.allow_username_update', '1', true);
  update public.profiles
  set username = v_clean, updated_at = now()
  where id = p_target_user_id;

  return true;
end;
$$;

create or replace function public.rkb_admin_review_request(p_request_id uuid, p_decision text, p_admin_note text default '')
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_caller_role text;
  v_req public.rkb_user_requests%rowtype;
  v_dec text := lower(trim(coalesce(p_decision, '')));
begin
  select lower(trim(coalesce(role, ''))) into v_caller_role from public.profiles where id = auth.uid();
  if v_caller_role not in ('super_admin', 'superadmin') then
    raise exception 'Super Admin permission required';
  end if;

  if v_dec not in ('approved', 'rejected', 'revoked') then
    raise exception 'Decision must be approved, rejected, or revoked';
  end if;

  select * into v_req from public.rkb_user_requests where id = p_request_id;
  if not found then
    raise exception 'Request not found';
  end if;

  if v_req.request_type = 'username_change' and v_dec = 'approved' then
    perform public.rkb_admin_update_username(v_req.user_id, v_req.requested_value);
  elsif v_req.request_type = 'verification_tick' then
    if v_dec = 'approved' then
      perform public.rkb_admin_set_verification_badge(v_req.user_id, v_req.requested_value);
    elsif v_dec = 'revoked' then
      perform public.rkb_admin_set_verification_badge(v_req.user_id, 'none');
    end if;
  end if;

  update public.rkb_user_requests
  set status = v_dec,
      admin_note = coalesce(p_admin_note, ''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_request_id;

  return true;
end;
$$;

-- 6. Public helper RPC to fetch verification badges by user IDs so badges render on articles/comments/headers
create or replace function public.rkb_get_public_badges()
returns jsonb
language sql
security definer
set search_path = pg_catalog, public
as $$
  select coalesce(
    jsonb_object_agg(
      id::text,
      case
        when lower(trim(coalesce(role, ''))) in ('super_admin', 'superadmin') then 'gold'
        else coalesce(nullif(verification_badge, ''), 'none')
      end
    ),
    '{}'::jsonb
  )
  from public.profiles
  where coalesce(verification_badge, 'none') <> 'none'
     or lower(trim(coalesce(role, ''))) in ('super_admin', 'superadmin');
$$;

revoke all on function public.rkb_admin_set_verification_badge(uuid, text) from public, anon;
revoke all on function public.rkb_admin_update_username(uuid, text) from public, anon;
revoke all on function public.rkb_admin_review_request(uuid, text, text) from public, anon;
revoke all on function public.rkb_get_public_badges() from public;

grant execute on function public.rkb_admin_set_verification_badge(uuid, text) to authenticated;
grant execute on function public.rkb_admin_update_username(uuid, text) to authenticated;
grant execute on function public.rkb_admin_review_request(uuid, text, text) to authenticated;
grant execute on function public.rkb_get_public_badges() to anon, authenticated;
