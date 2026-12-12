-- RK BlogSphere — User Management advanced account controls
-- Adds the independent Enable/Disable flag while retaining Suspend/Reactivate.
-- Existing users remain enabled unless their is_active value was already false.
-- Run once in Supabase SQL Editor as the project owner.

begin;

alter table public.profiles
  add column if not exists is_active boolean default true,
  add column if not exists is_suspended boolean default false;

update public.profiles set is_active = true where is_active is null;
update public.profiles set is_suspended = false where is_suspended is null;

alter table public.profiles alter column is_active set default true;
alter table public.profiles alter column is_active set not null;
alter table public.profiles alter column is_suspended set default false;
alter table public.profiles alter column is_suspended set not null;

-- Preserve current Auth bans as the separate Suspend state before adding Disable.
do $$
begin
  if to_regclass('auth.users') is not null then
    begin
      execute $q$
        update public.profiles p
        set is_suspended = true
        from auth.users u
        where u.id = p.id
          and u.banned_until is not null
          and u.banned_until > now()
          and p.is_suspended = false
      $q$;
    exception when undefined_column then
      raise notice 'Auth banned_until is not available; existing suspension flags are retained.';
    end;
  end if;
end $$;

create index if not exists profiles_is_active_is_suspended_idx
  on public.profiles (is_active, is_suspended);

-- Keep these columns private: profile directory RLS still limits full profile reads to Super Admin.
-- Users may read their own status only through their existing own-profile SELECT policy.

commit;

-- Read-only verification
select
  count(*) as total_profiles,
  count(*) filter (where is_active) as enabled_accounts,
  count(*) filter (where not is_active) as disabled_accounts,
  count(*) filter (where is_suspended) as suspended_accounts
from public.profiles;
