-- RK BlogSphere Social Connect — Phase 2: Private Chat
-- Additive migration. Creates isolated chat tables; does not drop or alter existing BlogSphere tables.

create extension if not exists pgcrypto;

create table if not exists public.social_conversations (
  id uuid primary key default gen_random_uuid(),
  user_one uuid not null references auth.users(id) on delete cascade,
  user_two uuid not null references auth.users(id) on delete cascade,
  started_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint social_conversation_distinct_users check (user_one <> user_two),
  constraint social_conversation_sorted_users check (user_one < user_two),
  constraint social_conversation_starter check (started_by = user_one or started_by = user_two),
  constraint social_conversation_pair_unique unique (user_one, user_two)
);

create table if not exists public.social_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.social_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint social_message_distinct_users check (sender_id <> recipient_id)
);

create index if not exists social_conversations_user_one_idx on public.social_conversations(user_one, created_at desc);
create index if not exists social_conversations_user_two_idx on public.social_conversations(user_two, created_at desc);
create index if not exists social_messages_conversation_created_idx on public.social_messages(conversation_id, created_at asc);
create index if not exists social_messages_recipient_unread_idx on public.social_messages(recipient_id, read_at) where read_at is null;

alter table public.social_conversations enable row level security;
alter table public.social_messages enable row level security;

-- A new conversation can only be started by a user who is already an accepted follower of the recipient.
drop policy if exists "social chat participants read conversations" on public.social_conversations;
create policy "social chat participants read conversations"
on public.social_conversations for select to authenticated
using (user_one = auth.uid() or user_two = auth.uid());

drop policy if exists "accepted followers start conversations" on public.social_conversations;
create policy "accepted followers start conversations"
on public.social_conversations for insert to authenticated
with check (
  started_by = auth.uid()
  and (user_one = auth.uid() or user_two = auth.uid())
  and exists (
    select 1 from public.social_follows f
    where f.follower_id = auth.uid()
      and f.following_id = case when user_one = auth.uid() then user_two else user_one end
      and f.status = 'accepted'
  )
);

drop policy if exists "chat participants read messages" on public.social_messages;
create policy "chat participants read messages"
on public.social_messages for select to authenticated
using (
  exists (
    select 1 from public.social_conversations c
    where c.id = conversation_id
      and (c.user_one = auth.uid() or c.user_two = auth.uid())
  )
);

drop policy if exists "chat participants send messages" on public.social_messages;
create policy "chat participants send messages"
on public.social_messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and exists (
    select 1 from public.social_conversations c
    where c.id = conversation_id
      and (
        (c.user_one = auth.uid() and c.user_two = recipient_id)
        or (c.user_two = auth.uid() and c.user_one = recipient_id)
      )
  )
);

drop policy if exists "recipients mark messages read" on public.social_messages;
create policy "recipients mark messages read"
on public.social_messages for update to authenticated
using (recipient_id = auth.uid())
with check (recipient_id = auth.uid() and sender_id <> auth.uid());

grant select, insert on public.social_conversations to authenticated;
grant select, insert on public.social_messages to authenticated;
grant update (read_at) on public.social_messages to authenticated;

comment on table public.social_conversations is
'RK Social Connect private one-to-one conversations. A conversation can only be initiated by an accepted follower.';
comment on table public.social_messages is
'RK Social Connect private messages. Only conversation participants can read; sender identity is enforced by RLS.';
