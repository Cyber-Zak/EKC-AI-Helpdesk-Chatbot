-- Phase 5: Server-side conversations, messages, and PII-redacted query logs.
-- Strict default-deny RLS: automatic Supabase table grants are explicitly revoked
-- from PUBLIC, anon, and authenticated. Only server-side service_role has access.
-- All ownership checks (by hashed httpOnly session cookie) are enforced in server routes.

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  session_hash text not null,
  title text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  is_refusal boolean not null default false,
  feedback text check (feedback in ('up', 'down')),
  created_at timestamptz not null default now()
);

create table if not exists public.query_logs (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) on delete set null,
  message_id uuid references public.messages(id) on delete set null,
  query_redacted text not null,
  top_vector_score double precision,
  is_refusal boolean not null default false,
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  helpful boolean,
  created_at timestamptz not null default now()
);

create index if not exists conversations_session_updated_idx
  on public.conversations (session_hash, updated_at desc);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at asc);

create index if not exists query_logs_message_id_idx
  on public.query_logs (message_id);

-- Enforce Row Level Security on every new table (default-deny for non-service roles).
alter table public.conversations enable row level security;
alter table public.conversations force row level security;

alter table public.messages enable row level security;
alter table public.messages force row level security;

alter table public.query_logs enable row level security;
alter table public.query_logs force row level security;

-- Explicitly revoke automatic Supabase grants from public, anon, and authenticated.
revoke all privileges on table public.conversations from public, anon, authenticated;
revoke all privileges on table public.messages from public, anon, authenticated;
revoke all privileges on table public.query_logs from public, anon, authenticated;

revoke all privileges on all sequences in schema public from public, anon, authenticated;

alter default privileges in schema public
  revoke all on tables from anon, authenticated;

alter default privileges in schema public
  revoke all on sequences from anon, authenticated;

alter default privileges in schema public
  revoke execute on functions from public, anon, authenticated;

-- Grant access strictly to server-side service_role.
grant select, insert, update, delete on table public.conversations to service_role;
grant select, insert, update, delete on table public.messages to service_role;
grant select, insert, update, delete on table public.query_logs to service_role;
