# Phase 3 Report — Supabase pgvector Schema, Ingestion Pipeline & Hybrid Retrieval

Date: 2026-12-26  
Branch: `v3-nextjs`  
Scope check: **No** real streaming (Phase 4) and **no** server-side history/feedback (Phase 5) were added. **No** file's `verified` flag in `knowledge/processed/` was modified. **No** secret keys were read, printed, or committed.

---

## 1. Changes Made

### Validator Update (accepts `verified: true` and `verified: false`)
- `scripts/validate_knowledge.py` — updated `verified` check to accept boolean `"true"` or `"false"` and reject any other value.
- `scripts/test_validate_knowledge.py` — replaced `test_verified_true_rejected_in_phase_1` with `test_verified_true_accepted` and added `test_invalid_verified_value_rejected` (13 unit tests total).

### Supabase Migration (`pgvector` + FTS + strict RLS)
- `supabase/migrations/20261226000001_knowledge_base.sql`:
  - Enables `vector` and `pgcrypto` extensions.
  - Creates `public.knowledge_documents` (metadata, `verified`, `content_hash`, `embedding_model`, `embedding_dimensions`, timestamps) and `public.knowledge_chunks` (heading, content, metadata, generated stored `tsvector` column `fts`, `embedding vector(768)`, `unique (document_id, chunk_index)`, `on delete cascade`).
  - Adds B-tree (`document_id`), GIN (`fts`), and HNSW cosine (`embedding vector_cosine_ops`) indexes.
  - Enables **and forces** RLS on both tables.
  - Explicitly executes `REVOKE ALL PRIVILEGES` from `public, anon, authenticated` on both tables and all sequences in `public`, sets `ALTER DEFAULT PRIVILEGES` revokes for future tables/sequences/functions in `public`, and grants CRUD strictly to `service_role`.
  - Creates `public.match_knowledge_chunks(...)` hybrid retrieval RPC (Reciprocal Rank Fusion combining cosine similarity and Postgres `websearch_to_tsquery` + `ts_rank_cd`, `security invoker`, `set search_path = public, extensions`, defaulting `only_verified = true`).
  - Explicitly executes `REVOKE EXECUTE` on `match_knowledge_chunks` from `public, anon, authenticated` and grants `EXECUTE` strictly to `service_role`.
- `.env.example` — documents required/optional env var names only (zero values/secrets).

### RAG Pipeline & CLI Scripts
- `src/lib/env.ts` — Zod-validated env readers for `GOOGLE_GENERATIVE_AI_API_KEY` (or `GEMINI_API_KEY`), `GEMINI_EMBEDDING_MODEL` (default `gemini-embedding-001`), `GEMINI_EMBEDDING_DIMENSIONS` (default `768`), `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
- `src/lib/db/supabase-admin.ts` — server-only Supabase client using `SUPABASE_SECRET_KEY`.
- `src/lib/rag/chunker.ts` — YAML frontmatter parser, heading-breadcrumb splitter, atomic block grouping keeping Markdown tables (`|...|`) and lists (including nested sub-items) **whole**, drops heading-only empty docs, and computes SHA-256 hash over content + model + dimensions.
- `src/lib/rag/embed.ts` — uses official `@google/genai@3.12.0` SDK; checked against live Gemini API docs (`gemini-embedding-001` uses `taskType: "RETRIEVAL_DOCUMENT"` / `"RETRIEVAL_QUERY"` + L2 normalization when dimensions < 3072; `gemini-embedding-2` uses text-prefix format without `taskType`). Includes bounded exponential retry for transient 429/5xx errors.
- `src/lib/rag/ingest.ts` — idempotent `ingestKnowledgeDirectory` (strictly skips `verified: false`, skips unchanged files via `content_hash`, replaces chunks atomically per updated doc, deletes docs whose files were removed or flipped back to `verified: false`, throws if a `verified: true` file yields 0 chunks) + `SupabaseKnowledgeStore`.
- `src/lib/rag/retrieve.ts` — typed `retrieveKnowledge(query, options)` calling `match_knowledge_chunks` RPC and returning `vectorScore`, `ftsScore`, `rrfScore`, content, metadata, and source fields.
- `scripts/load-env.ts` — minimal `.env.local` loader that never overrides existing vars or prints values.
- `scripts/ingest.ts` (`npm run ingest`), `scripts/verify-rls.ts` (`npm run test:rls`), `scripts/eval-retrieval.ts` (`npm run eval:retrieval`).
- Installed `@google/genai`, `@supabase/supabase-js`, and dev dependency `tsx`.

### Retrieval Evaluation Set (`eval/retrieval.json`)
- Created **48 queries** targeting **only** facts present in the 20 currently `verified: true` files (0 queries referencing the 4 `verified: false` files or removed claims):
  - `direct`: 10
  - `typo`: 11
  - `casual`: 12
  - `abbreviation`: 15
- Verified automatically by `tests/unit/supabase-migration.test.ts`.

### Unit Tests Added (`tests/unit/`)
- `chunker.test.ts` (6 tests): frontmatter parsing/validation, heading breadcrumbs, empty doc drop, intact tables > `maxChunkChars`, intact nested lists, hash sensitivity.
- `ingest.test.ts` (2 tests): verified-only filtering, unchanged skip / zero-duplicate re-run, modified update, deleted removal, flipped-to-unverified removal, empty-verified error.
- `embed.test.ts` (3 tests): L2 normalization, `gemini-embedding-001` vs `gemini-embedding-2` request shapes.
- `retrieve.test.ts` (2 tests): blank query short-circuit, RPC parameters and response mapping.
- `supabase-migration.test.ts` (4 tests): static SQL security invariants (RLS enable/force, revokes from `public, anon, authenticated`, grants to `service_role`, default privileges) + `eval/retrieval.json` integrity check.

---

## 2. Real Test Output

### Python Validator & Unit Tests
```text
Command exited with code 0.
PASSED: 24 processed markdown files verified with valid metadata and no unexpected PII/contacts.
Ran 13 tests in 0.010s — OK
(includes test_verified_true_accepted and test_invalid_verified_value_rejected)
```

### Chunker Dry-Run over `knowledge/processed/`
```text
Command exited with code 0.
about-ekctc.md                       chunks=1 [L]
anti-ragging-and-grievance.md        chunks=2 [L][L]
campus-facilities.md                 chunks=3 [L][L][L]
campus-life-and-events.md            chunks=1 [L]
contact-and-location.md              chunks=1 [L]
courses-and-departments.md           chunks=2 [L][L]
discipline-and-policies.md           chunks=1 [L]
eligibility-and-admissions.md        chunks=1 [L]
exams-and-assessment.md              chunks=1 [L]
hostel.md                            chunks=1 [L]
internships.md                       chunks=1 [L]
ktu-overview.md                      chunks=1 [L]
library.md                           chunks=1 [L]
placements.md                        chunks=1 [L]
research-and-innovation.md           chunks=1 [L]
results-and-portals.md               chunks=1 [L]
scholarships-and-financial-aid.md    chunks=1 [P]
seat-structure-and-intake.md         chunks=1 [T]
training-programs.md                 chunks=1 [L]
transport.md                         chunks=1 [L]
TOTAL: { verifiedFiles: 20, unverifiedFiles: 4, totalChunks: 24 }
```

### `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`
```text
Command exited with code 0.

> ekc-ai-helpdesk-chatbot@3.0.0 lint
> eslint

> ekc-ai-helpdesk-chatbot@3.0.0 typecheck
> tsc --noEmit

> ekc-ai-helpdesk-chatbot@3.0.0 test
> vitest run

 Test Files  10 passed (10)
      Tests  30 passed (30)
   Duration  4.22s

> ekc-ai-helpdesk-chatbot@3.0.0 build
> next build

▲ Next.js 16.5.3 (Turbopack)
- Environments: .env.local
✓ Compiled successfully in 779ms
  Finished TypeScript in 2.7s ...
Route (app)
┌ ○ /
├ ○ /_not-found
└ ƒ /api/chat

> ekc-ai-helpdesk-chatbot@3.0.0 test:e2e
> node scripts/run-e2e.mjs

  ok 1 [desktop] › tests\e2e\chat.spec.ts:86:1 › short placeholder and auto-growing textarea work at 320px and 375px (780ms)
  ok 4 [mobile] › tests\e2e\chat.spec.ts:86:1 › short placeholder and auto-growing textarea work at 320px and 375px (785ms)
  ok 2 [desktop] › tests\e2e\chat.spec.ts:18:1 › send a message, receive streamed mock reply, and verify responsive layout (1.5s)
  ok 3 [mobile] › tests\e2e\chat.spec.ts:18:1 › send a message, receive streamed mock reply, and verify responsive layout (1.5s)
  ok 5 [desktop] › tests\e2e\chat.spec.ts:136:1 › clear chat preserves history, and delete chat / clear history require confirmation (2.7s)
  ok 6 [mobile] › tests\e2e\chat.spec.ts:136:1 › clear chat preserves history, and delete chat / clear history require confirmation (2.9s)

  6 passed (3.6s)
PW_EXIT=0
PORT_3000_CLEAR
```

*(Non-fatal warning from `vitest`: ESM syntax in `vitest.config.ts` inside a CommonJS package.)*

---

## 3. Exact Steps You Need to Run in Supabase & Locally

Your `.env.local` currently contains key names: `GOOGLE_GENERATIVE_AI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, and `SUPABASE_SECRET_KEY` (values were never read or printed).

1. **Apply the migration in Supabase:**
   - Open your Supabase Dashboard → **SQL Editor** → **New query**.
   - Paste the full contents of [20261226000001_knowledge_base.sql](file:///c:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot/supabase/migrations/20261226000001_knowledge_base.sql) and click **Run**.
   - *(Optional, recommended in Dashboard → API Settings)*: disable **"Automatically expose new tables"** for defense in depth.
2. **Add your publishable key & embedding env vars to `.env.local`:**
   - From Supabase Dashboard → **Project Settings → API Keys**, copy the **Publishable** key (`sb_publishable_...`) and add:
     ```env
     NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
     GEMINI_EMBEDDING_MODEL=gemini-embedding-001
     GEMINI_EMBEDDING_DIMENSIONS=768
     ```
   - *(Confirm `gemini-embedding-001` is on your Google AI Studio key's free tier; if you choose `gemini-embedding-2` or a different dimension, update `vector(768)` in the migration to match before running it.)*
3. **Run the live RLS, ingestion, duplicate-free re-run, and retrieval eval commands:**
   ```powershell
   npm run test:rls
   npm run ingest
   npm run ingest
   npm run eval:retrieval
   ```
   - `npm run test:rls` must report **9/9 probes DENIED (OK)**.
   - First `npm run ingest` should report `Ingested/updated: 20`, `Ignored (unverified): 4`, `Chunks written: 24`.
   - Second `npm run ingest` should report `Ingested/updated: 0`, `Skipped (unchanged): 20`, `Chunks written: 0`.
   - `npm run eval:retrieval` must achieve **Hit@5 >= 90%** across the 48 queries in `eval/retrieval.json` and print any misses.

---

## 4. Manual Checks for You

1. Review [retrieval.json](file:///c:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot/eval/retrieval.json) (all 48 queries) and flag any phrasing or expected-source adjustments you want before locking the benchmark.
2. Confirm the 24-chunk layout from the dry-run looks right (tables and lists intact, 4 unverified files ignored).
3. Run the Supabase migration + 4 live commands above and share the terminal output (without any keys) so I can record the real live numbers and fix any retrieval misses before closing Phase 3.

---

## 5. Live Verification Results (Passed)

Phase 3 live checks completed by the user against Supabase + Gemini:
- **Publishable-key RLS probe (`npm run test:rls`):** **9/9 probes denied** (publishable key cannot read, insert, update, delete, or execute `match_knowledge_chunks`).
- **Idempotent re-ingestion (`npm run ingest` run twice):** **no duplicates created** on re-run.
- **Hybrid retrieval evaluation (`eval/retrieval.json`, 48 queries):**
  - **Hit@1:** `46/48` (`95.8%`)
  - **Hit@5:** `48/48` (`100.0%` — target `>= 90%` met with `0` misses at top 5)

*(Note: Individual Hit@1 miss details were not pasted back; re-run `npm run eval:retrieval` anytime to inspect Hit@1 ranking details. `vitest.config.ts` still emits a harmless ESM-in-CJS warning.)*
