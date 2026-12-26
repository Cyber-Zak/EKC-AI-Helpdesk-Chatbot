-- Optional DB-level defense-in-depth: cascade query_logs deletion when a
-- conversation or message is deleted directly in SQL. Application code in
-- SupabaseChatHistoryStore already deletes matching query_logs explicitly.

alter table public.query_logs
  drop constraint if exists query_logs_conversation_id_fkey,
  add constraint query_logs_conversation_id_fkey
    foreign key (conversation_id) references public.conversations(id) on delete cascade;

alter table public.query_logs
  drop constraint if exists query_logs_message_id_fkey,
  add constraint query_logs_message_id_fkey
    foreign key (message_id) references public.messages(id) on delete cascade;

-- Keep strict RLS and revoked API grants intact on query_logs.
alter table public.query_logs enable row level security;
alter table public.query_logs force row level security;
revoke all privileges on table public.query_logs from public, anon, authenticated;
grant select, insert, update, delete on table public.query_logs to service_role;
