# EKC AI Helpdesk Chatbot (v3)

A grounded Retrieval-Augmented Generation (RAG) helpdesk chatbot for **Eranad Knowledge City Technical Campus (EKCTC), Manjeri**, rebuilt with **Next.js (App Router)**, **Vercel AI SDK**, **Gemini API**, and **Supabase Postgres (`pgvector`)**.

> **Disclaimer:** Unofficial student project. Confirm important details (fees, dates, seats, rules, and policies) directly with the college office.

The original FastAPI + TF-IDF/keyword baseline is preserved unchanged inside [`legacy/`](legacy/) for research comparison.

---

## Features

- **Grounded RAG answers in simple English:** Answers come only from verified Markdown documents in `knowledge/processed/` (never inventing fees, dates, seat splits, rules, or placement packages). Shows **source pills** beneath grounded replies.
- **Typo, casual phrasing & follow-up support:** Hybrid retrieval (cosine vector similarity + Postgres full-text search via Reciprocal Rank Fusion) paired with conversation-aware follow-up query rewriting (e.g., *"courses?"* → *"fees for the cyber one"*).
- **Honest refusals & partial answers:** Gates refusals strictly on cosine **vector similarity** (never RRF score) and grounding instructions; treats lists as potentially incomplete and shares official office contacts from the verified KB when information is missing or partial.
- **Anonymous server-side chat history:** Random UUID stored in an `HttpOnly`, `SameSite=Lax`, `Secure`-on-HTTPS cookie (SHA-256 hashed in Supabase). Supports listing, opening, auto-titling, **Clear chat** (keeps old chat in history), and confirmed permanent **Delete chat** / **Clear history** (also removing `query_logs` rows).
- **Safety & resilience:** Prompt-injection guards, XML data-only delimiters, Zod request validation (`<= 500` chars), per-IP rate limiting, brief automatic retry on `429`/`503` + UI **Retry** button, PII-redacted `query_logs`, strict RLS with revoked `public`/`anon`/`authenticated` grants, and standard HTTP security headers.
- **Mobile-first accessible UI:** EKC branding & logo, light/dark mode (with FOUC prevention), suggested question cards, typing indicator, **Stop** mid-stream, **Regenerate** (without duplicating user messages), **Copy** with live-region confirmation, thumbs up/down feedback persisted to Supabase, `en-IN` voice input, and an auto-growing textarea tested at `320px` and `375px`.

---

## Architecture

```mermaid
flowchart LR
    U["Student Browser (Mobile / Desktop)"] -->|"POST /api/chat (httpOnly cookie)"| API["Next.js App Router API"]
    U -->|"GET / DELETE /api/conversations"| API
    U -->|"POST /api/feedback"| API

    API -->|"Validate + Rate Limit + Guards"| PIPE["RAG Chat Pipeline"]
    PIPE -->|"Follow-up rewrite (if history > 0)"| GEM["Gemini Chat Model (Vercel AI SDK)"]
    PIPE -->|"Embed query (GEMINI_EMBEDDING_MODEL)"| EMB["Gemini Embeddings API"]
    EMB -->|"Hybrid RPC (vector + FTS, RRF)"| DB[("Supabase Postgres + pgvector (RLS + service_role only)")]
    PIPE -->|"Vector score >= MIN_VECTOR_SIMILARITY?"| GATE{"Evidence Gate"}
    GATE -->|"No: fast-path refusal + KB contact"| U
    GATE -->|"Yes: grounded streamText"| GEM
    GEM -->|"Streamed reply + X-EKC-Sources"| U

    API -->|"Hashed session_hash ownership check"| DB
    KB["knowledge/processed/*.md (verified: true)"] -->|"npm run ingest"| EMB
    KB --> DB
```

---

## Screenshots

| Desktop (Light Mode) | Desktop (Dark Mode) | Mobile (`390×844`) |
| :---: | :---: | :---: |
| ![Desktop Light](docs/screenshots/desktop-light.png) | ![Desktop Dark](docs/screenshots/desktop-dark.png) | ![Mobile Home](docs/screenshots/mobile-home.png) |

*(Captured deterministically via `node scripts/capture-screenshots.mjs` using mocked API payloads so no API quota is consumed.)*

---

## Setup

### 1. Prerequisites
- Node.js 20+ and npm (verified with Node `v26.14.0`, npm `11.21.3`)
- Python 3.10+ (for the `knowledge/processed/` metadata/PII validator and `legacy/` baseline)
- A free-tier Google AI Studio API key (`GOOGLE_GENERATIVE_AI_API_KEY`)
- A Supabase project with `pgvector` enabled

### 2. Install Dependencies
```powershell
npm install
npx playwright install chromium
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your values (never commit `.env.local` or put real keys in `.env.example`):

```env
GOOGLE_GENERATIVE_AI_API_KEY=
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
GEMINI_EMBEDDING_DIMENSIONS=768
GEMINI_CHAT_MODEL=
MIN_VECTOR_SIMILARITY=0.62

NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
```

*(Model names come from environment variables rather than being hardcoded in source.)*

### 4. Run Supabase Migrations
In **Supabase Dashboard → SQL Editor**, run these migrations in order:
1. [`supabase/migrations/20261226000001_knowledge_base.sql`](supabase/migrations/20261226000001_knowledge_base.sql) — `knowledge_documents`, `knowledge_chunks` (`vector(768)` + `tsvector`), `match_knowledge_chunks` RPC, RLS + revoked API grants.
2. [`supabase/migrations/20261226000002_chat_history.sql`](supabase/migrations/20261226000002_chat_history.sql) — `conversations`, `messages`, `query_logs`, RLS + revoked API grants.
3. [`supabase/migrations/20261226000003_query_logs_cascade.sql`](supabase/migrations/20261226000003_query_logs_cascade.sql) — optional DB-level `ON DELETE CASCADE` on `query_logs` foreign keys (app code already deletes matching `query_logs` explicitly).

### 5. Verify RLS, Ingest Knowledge Base & Run
```powershell
python -B scripts/validate_knowledge.py   # Validates frontmatter & office contact/PII rules
npm run test:rls                          # Proves publishable key is denied (21/21 probes)
npm run ingest                            # Ingests ONLY verified: true markdown files
npm run dev                               # Opens http://localhost:3000
```

### 6. Tests & Evaluations
```powershell
npm run lint              # ESLint
npm run typecheck         # TypeScript strict check
npm test                  # Vitest unit & component tests
npm run build             # Next.js production build
npm run test:e2e          # Playwright E2E (desktop + mobile, Windows-safe cleanup)
npm run eval:retrieval    # Live hybrid retrieval eval (48 queries in eval/retrieval.json)
npm run eval:chat         # Live free-tier RAG eval (66 cases in eval/chat-eval.json)
```

---

## Measured Test Results

### Legacy Baseline (`legacy/evaluate.py`, `tests.csv` — 152 intent queries)
| Mode | Accuracy | Macro-F1 | Latency |
| --- | ---: | ---: | ---: |
| Keyword only | `0.612` | `0.649` | `0.05 ms/query` |
| TF-IDF only | `0.888` | `0.898` | `0.96 ms/query` |
| Hybrid (v2.1) | `0.895` | `0.907` | `0.50 ms/query` |

### v3 RAG System (Phases 3–6)
| Check | Result |
| --- | --- |
| Knowledge validator (`scripts/validate_knowledge.py` + `unittest`) | `24` files passed; `13/13` tests passed |
| Live Supabase RLS (`npm run test:rls`) | **`21/21` publishable-key probes denied** (`42501: permission denied`) |
| Live idempotent re-ingestion (`npm run ingest` run twice) | **`20` verified files ingested (`24` chunks), `4` unverified skipped, `0` duplicates on re-run** |
| Live hybrid retrieval (`eval/retrieval.json`, 48 queries) | **Hit@1: `46/48` (`95.8%`) \| Hit@5: `48/48` (`100.0%`)** |
| Baseline live `eval:chat` (pre-prompt-fix unanswerable refusal rate) | `25/28` (`89.3%`) — prompt fixed afterward for `un-18` (Bosch non-denial) & plain English; `partial` eval category awaiting approval |
| Dependency audit (`npm audit`) | **`0` vulnerabilities** |
| Automated unit, build & Playwright E2E suites | See [`reports/phase-6.md`](reports/phase-6.md) for final Phase 6 outputs |

---

## Future Work

- **Vercel deployment** — production hosting, environment variable configuration, custom domain, and live HTTPS smoke checks.
- **Shared distributed rate limiting** — replace the single-instance in-memory limiter (`src/lib/rate-limit.ts`) with a shared store (e.g., Redis / Upstash) for multi-instance serverless deployments.
- **Verified institutional content gaps** — add official, current college documents for **fees, attendance rules, pass marks, activity points, KTU scheme-specific academic regulations, hostel/transport charges & timings, BCA intake/fees, and audited placement statistics** (currently kept out of the verified KB so the bot honestly refuses rather than guessing).
- **Finalize `eval:chat` `partial` category** — apply the approved `partial` scoring category to `eval/chat-eval.json` and `scripts/eval-chat.ts` and re-run the full live 66-case suite.
- **Clean Git history after key rotation** — rotate keys previously exposed in `.env.example` (commit `719058c`) before ever pushing `v3-nextjs` to a remote.

---

## License

MIT License (see repository history). Original `legacy/` baseline preserved intact.
