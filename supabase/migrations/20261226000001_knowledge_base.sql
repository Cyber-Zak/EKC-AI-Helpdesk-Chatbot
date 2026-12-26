-- Phase 3: Verified Knowledge Base schema with pgvector + Postgres FTS + strict RLS.
-- Automatic table grants are enabled in Supabase, so we explicitly enable/force RLS
-- and REVOKE all privileges from PUBLIC, anon, and authenticated on tables, sequences,
-- and functions, granting access strictly to service_role (server-side only).
--
-- Vector dimension matches GEMINI_EMBEDDING_DIMENSIONS (default: 768 for gemini-embedding-001).
-- If you change GEMINI_EMBEDDING_DIMENSIONS, update vector(768) here and re-ingest.

create extension if not exists vector;
create extension if not exists pgcrypto;

create table if not exists public.knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  source_file text not null,
  source_date date not null,
  verified boolean not null default false,
  content_hash text not null,
  embedding_model text not null,
  embedding_dimensions integer not null check (embedding_dimensions > 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.knowledge_documents(id) on delete cascade,
  chunk_index integer not null check (chunk_index >= 0),
  heading text not null,
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  fts tsvector generated always as (
    to_tsvector('english', coalesce(heading, '') || ' ' || coalesce(content, ''))
  ) stored,
  embedding vector(768) not null,
  created_at timestamptz not null default now(),
  unique (document_id, chunk_index)
);

create index if not exists knowledge_chunks_document_id_idx
  on public.knowledge_chunks (document_id);

create index if not exists knowledge_chunks_fts_idx
  on public.knowledge_chunks using gin (fts);

create index if not exists knowledge_chunks_embedding_idx
  on public.knowledge_chunks using hnsw (embedding vector_cosine_ops);

-- Enforce Row Level Security on every table (default-deny for non-service roles).
alter table public.knowledge_documents enable row level security;
alter table public.knowledge_documents force row level security;

alter table public.knowledge_chunks enable row level security;
alter table public.knowledge_chunks force row level security;

-- Explicitly revoke automatic Supabase grants on tables and sequences.
revoke all privileges on table public.knowledge_documents from public, anon, authenticated;
revoke all privileges on table public.knowledge_chunks from public, anon, authenticated;

revoke all privileges on all sequences in schema public from public, anon, authenticated;

-- Prevent future objects created by the migration role in public from auto-granting API access.
alter default privileges in schema public
  revoke all on tables from anon, authenticated;

alter default privileges in schema public
  revoke all on sequences from anon, authenticated;

alter default privileges in schema public
  revoke execute on functions from public, anon, authenticated;

-- Allow server-side service_role only.
grant select, insert, update, delete on table public.knowledge_documents to service_role;
grant select, insert, update, delete on table public.knowledge_chunks to service_role;

-- Hybrid retrieval: cosine vector similarity + Postgres full-text search via Reciprocal Rank Fusion (RRF).
create or replace function public.match_knowledge_chunks(
  query_text text,
  query_embedding vector(768),
  match_count integer default 5,
  full_text_weight double precision default 1.0,
  semantic_weight double precision default 1.0,
  rrf_k integer default 50,
  only_verified boolean default true
)
returns table (
  chunk_id uuid,
  document_id uuid,
  document_slug text,
  document_title text,
  source_file text,
  source_date date,
  heading text,
  content text,
  metadata jsonb,
  vector_score double precision,
  fts_score double precision,
  rrf_score double precision
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with ts_query as (
    select websearch_to_tsquery('english', coalesce(query_text, '')) as q
  ),
  candidate_chunks as (
    select
      c.id,
      c.document_id,
      d.slug,
      d.title,
      d.source_file,
      d.source_date,
      c.heading,
      c.content,
      c.metadata,
      c.fts,
      (1.0 - (c.embedding <=> query_embedding))::double precision as vector_score,
      coalesce(ts_rank_cd(c.fts, tsq.q), 0.0)::double precision as fts_score,
      tsq.q
    from public.knowledge_chunks c
    join public.knowledge_documents d on d.id = c.document_id
    cross join ts_query tsq
    where (not only_verified or d.verified = true)
  ),
  semantic as (
    select
      id,
      row_number() over (order by vector_score desc) as rank_ix
    from candidate_chunks
    order by vector_score desc
    limit greatest(match_count * 4, 40)
  ),
  full_text as (
    select
      id,
      row_number() over (order by fts_score desc) as rank_ix
    from candidate_chunks
    where fts_score > 0 and fts @@ q
    order by fts_score desc
    limit greatest(match_count * 4, 40)
  ),
  fused as (
    select
      coalesce(s.id, f.id) as id,
      (
        coalesce(1.0 / (rrf_k + s.rank_ix), 0.0) * semantic_weight +
        coalesce(1.0 / (rrf_k + f.rank_ix), 0.0) * full_text_weight
      )::double precision as rrf_score
    from semantic s
    full outer join full_text f on s.id = f.id
    order by rrf_score desc
    limit greatest(match_count, 1)
  )
  select
    cc.id as chunk_id,
    cc.document_id,
    cc.slug as document_slug,
    cc.title as document_title,
    cc.source_file,
    cc.source_date,
    cc.heading,
    cc.content,
    cc.metadata,
    cc.vector_score,
    cc.fts_score,
    fz.rrf_score
  from fused fz
  join candidate_chunks cc on cc.id = fz.id
  order by fz.rrf_score desc, cc.vector_score desc;
$$;

-- Explicitly revoke EXECUTE from PUBLIC, anon, and authenticated; allow service_role only.
revoke execute on function public.match_knowledge_chunks(
  text, vector, integer, double precision, double precision, integer, boolean
) from public, anon, authenticated;

grant execute on function public.match_knowledge_chunks(
  text, vector, integer, double precision, double precision, integer, boolean
) to service_role;
