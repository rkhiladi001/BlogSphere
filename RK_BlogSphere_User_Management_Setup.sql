-- RK BlogSphere — Complete Super Admin User Management
-- Run once in Supabase Dashboard > SQL Editor.
-- This migration preserves existing posts/comments and does not delete users.
-- Auth-level suspension/verification/invitations are performed by the protected Edge Function.

begin;

-- Phone exists in some project versions; add it only when absent.
alter table public.profiles add column if not exists phone text;

-- The current six-role workspace requires Reader and Contributor in addition to legacy roles.
-- Keep legacy 'user' rows valid so older user records remain readable.
do $$
declare c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.profiles
  add constraint profiles_role_allowed_check
  check (role in ('user','reader','contributor','author','editor','admin','super_admin'));

create index if not exists profiles_role_created_at_idx
  on public.profiles (role, created_at desc);

create table if not exists public.p5_user_management_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  target_user_id uuid,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists p5_user_management_audit_created_idx
  on public.p5_user_management_audit (created_at desc);
create index if not exists p5_user_management_audit_target_idx
  on public.p5_user_management_audit (target_user_id, created_at desc);

alter table public.p5_user_management_audit enable row level security;
revoke all on public.p5_user_management_audit from anon, authenticated;
grant all on public.p5_user_management_audit to service_role;

commit;

-- Diagnostic confirmation
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'profiles'
  and column_name in ('id','email','username','full_name','bio','avatar_url','role','phone','created_at','updated_at')
order by ordinal_position;

select role, count(*) as users
from public.profiles
group by role
order by role;
