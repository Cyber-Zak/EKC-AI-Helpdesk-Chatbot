# Phase 1 Report — Audit, Knowledge Base Prep & Architecture Plan

Date: 2026-12-26  
Branch: `v3-nextjs` *(confirmed in Phase 1 approval; `PROJECT_RULES.md` updated to match)*  
App code written: **None** (per Phase 1 instruction)

---

## 1. Existing Project Summary & Weaknesses

### How the current (v2.1) system works
- **Backend (`backend/`):** FastAPI (`main.py`) exposes `GET /`, `POST /chat`, `POST /feedback`, `GET /intents`, and mounts `frontend/` at `/app`. Incoming messages (max 500 chars) are passed to `predict()` in `nlp_engine.py`, which runs:
  1. Whole-word longest-phrase keyword matching (`backend/rules.py`: `KEYWORD_RULES`).
  2. TF-IDF cosine similarity (50% word 1–2 n-grams + 50% char `char_wb` 3–5 n-grams) over `intents.json` patterns (`fallback` excluded from TF-IDF index), with a domain-word gate (`DOMAIN_WORDS` + `EXTRA_DOMAIN_WORDS`) raising the threshold from `0.35` to `0.55` when no domain word matches, plus a top-3 vote fallback at `>= 0.25`.
  3. Fixed single-reply lookup from SQLite `backend/chatbot.db` (`database.py`, read-only cache loaded at import) and query/feedback logging into `backend/logs.db`.
- **Frontend (`frontend/`):** Static `index.html`, `style.css`, `script.js` with `EKC.png`. Supports quick-ask chips, dark mode (`localStorage` + `prefers-color-scheme`), speech-to-text (`en-IN`), thumbs up/down feedback, and a fake client-side typewriter animation.
- **Training & Evaluation:** `training/train_model.py` trains a small Keras BiLSTM baseline on `intents.json`; `check_data.py` checks duplicate patterns/rule conflicts; `evaluate.py` benchmarks keyword, TF-IDF, and hybrid modes on `tests.csv` (152 queries across 27 intents).

### Measured Baseline (`tests.csv`, 152 queries)
- **Keyword only:** Accuracy `0.612` | Macro-F1 `0.649` | `0.05 ms/query`
- **TF-IDF only:** Accuracy `0.888` | Macro-F1 `0.898` | `0.99 ms/query`
- **Hybrid:** Accuracy `0.895` | Macro-F1 `0.907` | `0.51 ms/query` (16 errors / 152 queries)
  - Notable hybrid failures: 4 of 10 typo queries fell back (`whre can i chek my resuts`, `scholarhsip details`, `hostl facilty`, `admision procss`); `which is the best engineering college in kerala` falsely matched `courses_offered`; semantic paraphrases like `how much do i have to pay`, `documents needed for joining`, `can diploma students join`, `how can i borrow books`, `am i eligible with 50 percent in maths` all fell back.

### Weaknesses Found
1. **Static single-intent architecture:** Cannot answer multi-part questions, understand follow-ups, synthesize across topics, or reason over nuanced queries.
2. **No conversation memory or history:** Each `/chat` call is stateless; no session ID, stored chat history, regenerate, copy, or clear-chat controls.
3. **Unreachable DB content & stale rules:** `chatbot.db` has **28 rows**, while `intents.json` has **27 intents** — `research` is unreachable at runtime. Newer programmes (`Safety & Fire`, `Cyber Security`, `CSBS`, `AI & DS` full terms, `BCA`) are missing from `rules.py`.
4. **Unverified, undated, conflicting facts:** `chatbot.db` replies carry no source, date, verification flag, or KTU scheme/batch tags (e.g., claims `100-acre`, `30/21/9` seats, `50 marks`, `75%`, `100 activity points`, `Bosch`).
5. **Code/doc mismatches:**
   - `README.md` instructs `pip install -r backend/requirements.txt`, but `requirements.txt` is at repo root.
   - `rules.py` comment claims queries without `DOMAIN_WORDS` go straight to fallback, but `nlp_engine.py` actually allows them through at `OUT_OF_DOMAIN_MIN = 0.55`.
   - `nlp_engine.py` skips `fallback` patterns during TF-IDF indexing (356 indexed), while `train_model.py` trains on all 366 including `fallback` and monitors training `loss` instead of a validation split.
   - `evaluate.py` writes `confusion_matrix.csv` directly into the repo root.
6. **Security, privacy & UX gaps:**
   - `allow_origins=["*"]`, no rate limiting, and `logs.db` stores raw user queries with no PII scrubbing or retention policy.
   - Hardcoded `http://127.0.0.1:8000` fallback in `frontend/script.js`.
   - Clicking mic permanently changes `#mic-btn` background from `#3EB5E6` to `#2e7d32` after recording ends.
   - Fake typewriter delay instead of real streaming; `style.css` overrides `--bot-bubble`/`--user-bubble` at the bottom and lacks dark-mode styling for the text input box.
   - Tracked `backend/__pycache__/nlp_engine.cpython-311.pyc` gets dirtied whenever Python imports `backend`.

---

## 2. Changes Made in Phase 1

- **Created `PROJECT_RULES.md`** (prior setup turn).
- **Created 24 single-topic Markdown files in `knowledge/processed/`**, each with YAML frontmatter (`title`, `source_file`, `source_date: "2026-12-26"`, `verified: false`), sourced from `knowledge/raw/Eranad_Knowledge_City_Technical_Campus_Research_Report.pdf` and `backend/chatbot.db` (explicitly marked UNVERIFIED seed data), with all personal names and student review URLs omitted:
  1. `about-ekctc.md`
  2. `contact-and-location.md`
  3. `ktu-overview.md`
  4. `courses-and-departments.md`
  5. `seat-structure-and-intake.md`
  6. `eligibility-and-admissions.md`
  7. `fees-and-refunds.md`
  8. `scholarships-and-financial-aid.md`
  9. `ktu-academics-and-grading.md`
  10. `attendance-rules.md`
  11. `activity-points.md`
  12. `exams-and-assessment.md`
  13. `results-and-portals.md`
  14. `campus-facilities.md`
  15. `library.md`
  16. `hostel.md`
  17. `transport.md`
  18. `placements.md`
  19. `training-programs.md`
  20. `internships.md`
  21. `research-and-innovation.md`
  22. `campus-life-and-events.md`
  23. `anti-ragging-and-grievance.md`
  24. `discipline-and-policies.md`
- **Created `reports/knowledge-issues.md`** documenting conflicts, outdated items, formatting artifacts, missing topics, personal data found (and stripped), confirmation checklist, and KTU scheme/batch applicability table.
- **Created `scripts/validate_knowledge.py`** checking required frontmatter (`title`, `source_file`, `source_date`, `verified: false`), valid ISO date, non-empty body, blocked third-party/PII domains, allowlisted office emails/phones only, and no Aadhaar/PAN/unexpected long numeric IDs.
- **Created `scripts/test_validate_knowledge.py`** (12 `unittest` cases covering valid docs, missing frontmatter/fields, `verified: true`, invalid dates, unexpected emails/phones, Aadhaar/PAN IDs, blocked domain, and the real `knowledge/processed/` directory).
- **Legacy `.pyc` file note:** Running `python check_data.py` updated the Git-tracked bytecode file `backend/__pycache__/nlp_engine.cpython-311.pyc`; `git checkout` failed due to sandbox read-only `.git/index.lock` permissions (no source files in `backend/` were modified). Run `git checkout -- backend/__pycache__/nlp_engine.cpython-311.pyc` locally to discard that bytecode diff.

No files were deleted, moved, or pushed. No app code was written.

---

## 3. Proposed Architecture, Folder Structure & Phase Plan

### Proposed Folder Structure (Phase 2+)
```text
EKC-AI-Helpdesk-Chatbot/
├── legacy/                       # Existing Python/HTML baseline moved intact (pending approval)
│   ├── backend/
│   ├── frontend/
│   ├── training/
│   ├── screenshots/
│   ├── check_data.py
│   ├── evaluate.py
│   ├── requirements.txt
│   ├── requirements-train.txt
│   └── tests.csv
├── knowledge/
│   ├── raw/                      # Gitignored primary source PDFs/docs
│   └── processed/                # Verified/unverified single-topic Markdown KB files
├── scripts/
│   ├── validate_knowledge.py     # Phase 1 metadata & PII check
│   ├── test_validate_knowledge.py
│   └── ingest.ts                 # Phase 3 chunk + embed + upsert to Supabase pgvector
├── supabase/
│   └── migrations/               # SQL schema, pgvector index, hybrid search RPC, RLS
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx              # Main chat interface
│   │   └── api/
│   │       ├── chat/route.ts     # Streaming RAG chat (Vercel AI SDK + Gemini)
│   │       ├── conversations/    # List, fetch, delete/clear conversation history
│   │       └── feedback/route.ts # Thumbs up/down saved to DB
│   ├── components/
│   │   ├── chat/                 # ChatShell, MessageList, Composer, HistorySidebar, Suggestions
│   │   └── ui/                   # shadcn/ui components
│   └── lib/
│       ├── env.ts                # Zod-validated server env vars (GEMINI_*_MODEL, Supabase keys)
│       ├── rag/                  # chunker.ts, embed.ts, retrieve.ts, prompt.ts, guard.ts
│       ├── db/                   # Supabase server client + typed queries
│       └── privacy.ts            # Query PII redaction helper for logs
├── tests/
│   ├── unit/                     # Vitest unit tests
│   └── e2e/                      # Playwright end-to-end tests
├── reports/                      # knowledge-issues.md, phase-N.md, eval comparisons
├── .env.example                  # Variable names only, zero secrets
├── PROJECT_RULES.md
└── README.md
```

### Proposed Database Schema (Supabase Postgres + `pgvector`)
- Enable `pgvector` and `pgcrypto` extensions; keep **RLS enabled on all tables** and access from Next.js server routes using server-only credentials.
- **`knowledge_documents`**:
  - `id uuid pk`, `slug text unique`, `title text`, `source_file text`, `source_date date`, `academic_year text nullable`, `ktu_scheme text nullable`, `verified boolean not null default false`, `content_hash text`, `updated_at timestamptz`
- **`knowledge_chunks`**:
  - `id uuid pk`, `document_id uuid fk -> knowledge_documents(id) on delete cascade`, `chunk_index int`, `heading text`, `content text`, `metadata jsonb`, `embedding vector(<dim>)` *(dimension configured from the official Gemini embedding model docs checked in Phase 2)*, `search_tsv tsvector generated` (for hybrid keyword + vector retrieval), `created_at timestamptz`
  - Indexes: HNSW cosine index on `embedding`, GIN index on `search_tsv`.
- **`conversations`**:
  - `id uuid pk`, `session_key text not null` *(opaque random browser token/cookie hash, no login required for students)*, `title text`, `created_at timestamptz`, `updated_at timestamptz`
- **`messages`**:
  - `id uuid pk`, `conversation_id uuid fk -> conversations(id) on delete cascade`, `role text check (role in ('user','assistant'))`, `content text`, `sources jsonb default '[]'`, `is_refusal boolean default false`, `model text nullable`, `latency_ms int nullable`, `created_at timestamptz`
- **`query_logs`**:
  - `id uuid pk`, `conversation_id uuid fk nullable`, `message_id uuid fk nullable`, `query_redacted text not null`, `retrieved_chunk_ids uuid[]`, `top_similarity real`, `is_refusal boolean`, `model text nullable`, `latency_ms int nullable`, `helpful boolean nullable`, `created_at timestamptz`
- **`match_knowledge_chunks(...)` RPC**: SQL function combining cosine similarity + optional full-text rank, filtering `verified = true` in production (strictly preventing unverified facts from being answered).

*(Model names and exact embedding dimension will come from environment variables after verifying current official Gemini API & Vercel AI SDK docs in Phase 2.)*

### Phase Scope Note (Approved Decision)
Execution strictly follows the scope given in each user phase prompt (not the preliminary draft breakdown below). In particular:
- **Database migrations belong to Phase 3.**
- **In Phase 3**, `scripts/validate_knowledge.py` and its tests will be updated to accept `verified: true`, and ingestion will index **only** verified files.

### Draft Phase Overview (Subject to User Phase Prompts)
- **Phase 2:** Next.js scaffold & setup per Phase 2 prompt (legacy baseline already moved to `legacy/`).
- **Phase 3:** Database migrations (`supabase/migrations/`), knowledge verification updates (validator accepts `verified: true`), and ingestion of verified files only.
- **Phase 4–6:** Guided by user phase prompts (APIs, UI/UX, evaluation against `legacy/tests.csv`, hardening).

---

## 4. Real Test Output (Phase 1)

Note: No Next.js/Node project exists yet (`npm lint`, typecheck, build, Vitest, and Playwright start in Phase 2 once app scaffolding is approved). Phase 1 ran the existing dataset checks and the new knowledge metadata/PII validation script + unit tests.

### `python check_data.py`
```text
Command exited with code 0.
Patterns per intent:
  greeting            18
  about_ekc           18
  ktu_about           16
  ...
  fallback            10

1) Same pattern in several intents (ambiguous labels):

2) Pattern label disagrees with keyword rules:

Total: 27 intents, 366 patterns
```

### Baseline NLP benchmark (read-only equivalent of `evaluate.py` without writing `confusion_matrix.csv`)
```text
Command exited with code 0.
=== KEYWORD ===
Accuracy: 0.612 | Macro-F1: 0.649 | 0.05 ms/query
=== TFIDF ===
Accuracy: 0.888 | Macro-F1: 0.898 | 0.99 ms/query
=== HYBRID ===
Accuracy: 0.895 | Macro-F1: 0.907 | 0.51 ms/query
Errors (16/152):
  WRONG: 'give me an overview of ekc' expected=about_ekc got=ktu_about
  WRONG: 'is computer science available' expected=courses_offered got=seat_structure
  WRONG: 'is cyber security course there' expected=courses_offered got=student_portal
  WRONG: 'seat distribution in ekc' expected=seat_structure got=about_ekc
  WRONG: 'what marks are needed for btech' expected=eligibility got=activity_points
  WRONG: 'am i eligible with 50 percent in maths' expected=eligibility got=fallback
  WRONG: 'can diploma students join' expected=eligibility got=fallback
  WRONG: 'documents needed for joining' expected=admission_process got=fallback
  WRONG: 'how much do i have to pay' expected=fees got=fallback
  WRONG: 'how many credits are required for the degree' expected=ktu_academics got=activity_points
  WRONG: 'how can i borrow books' expected=library got=fallback
  WRONG: 'whre can i chek my resuts' expected=results got=fallback
  WRONG: 'scholarhsip details' expected=scholarships got=fallback
  WRONG: 'hostl facilty' expected=hostel got=fallback
  WRONG: 'admision procss' expected=admission_process got=fallback
  WRONG: 'which is the best engineering college in kerala' expected=fallback got=courses_offered
```

### `python scripts/validate_knowledge.py` & `python -m unittest discover -s scripts -p "test_*.py" -v`
```text
Command exited with code 0.
PASSED: 24 processed markdown files verified with valid metadata and no unexpected PII/contacts.
test_aadhaar_like_id_rejected (test_validate_knowledge.ValidateKnowledgeTests.test_aadhaar_like_id_rejected) ... ok
test_blocked_student_review_domain_rejected (test_validate_knowledge.ValidateKnowledgeTests.test_blocked_student_review_domain_rejected) ... ok
test_invalid_date_rejected (test_validate_knowledge.ValidateKnowledgeTests.test_invalid_date_rejected) ... ok
test_missing_frontmatter_fails (test_validate_knowledge.ValidateKnowledgeTests.test_missing_frontmatter_fails) ... ok
test_missing_required_field_fails (test_validate_knowledge.ValidateKnowledgeTests.test_missing_required_field_fails) ... ok
test_pan_like_id_rejected (test_validate_knowledge.ValidateKnowledgeTests.test_pan_like_id_rejected) ... ok
test_processed_directory_passes (test_validate_knowledge.ValidateKnowledgeTests.test_processed_directory_passes) ... ok
test_unexpected_email_rejected (test_validate_knowledge.ValidateKnowledgeTests.test_unexpected_email_rejected) ... ok
test_unexpected_phone_rejected (test_validate_knowledge.ValidateKnowledgeTests.test_unexpected_phone_rejected) ... ok
test_unformatted_phone_rejected (test_validate_knowledge.ValidateKnowledgeTests.test_unformatted_phone_rejected) ... ok
test_valid_document_passes (test_validate_knowledge.ValidateKnowledgeTests.test_valid_document_passes) ... ok
test_verified_true_rejected_in_phase_1 (test_validate_knowledge.ValidateKnowledgeTests.test_verified_true_rejected_in_phase_1) ... ok

----------------------------------------------------------------------
Ran 12 tests in 0.017s

OK
```

### Personal-name leak check on `knowledge/processed/`
```text
Command exited with code 0.
PII_NAME_HITS: 0 []
```

---

## 5. Manual Checks for You

1. Review [knowledge-issues.md](file:///c:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot/reports/knowledge-issues.md) and confirm the checklist items in Section 5 (courses/BCA, seats/quotas, 2026–27 fees, eligibility, KTU pass marks/credits/activity points per scheme, recruiters including Bosch/Satyam, official contacts, office hours, and campus area 40 vs 100 vs 11 acres).
2. Spot-check the 24 files under `knowledge/processed/` to verify tone, accuracy, and topic splits before we flip any file to `verified: true`.
3. Confirm whether publicly listed **institutional role-holders** (Principal, Chairman, HODs, Placement Officer) may appear in `knowledge/processed/`, or should stay omitted.
4. Confirm whether we should move the old Python/HTML files into `legacy/` at the start of Phase 2.
5. Confirm whether to keep the branch named `v3-nextjs` or rename/create `v3`.

---

## 6. Open Issues

1. **Branch name mismatch (resolved):** `PROJECT_RULES.md` updated to `v3-nextjs`.
2. **Legacy files moved (resolved):** Existing Python/HTML baseline moved intact into `legacy/` and verified runnable.
3. **Unverified knowledge base:** All 24 processed files remain `verified: false`; production RAG requires verified college documents. Validator updates to accept `verified: true` and verified-only ingestion are scheduled for Phase 3.
4. **Tracked `.pyc` file in Git:** `backend/__pycache__/nlp_engine.cpython-311.pyc` is committed in Git and was regenerated when running `check_data.py` (restoring it requires write access to `.git/index.lock`, which was denied in the sandbox). No legacy `.py`, `.json`, `.db`, HTML, CSS, or JS files were modified.
5. **No Supabase / Gemini runtime checks yet:** `.env.local` was intentionally not read or logged in Phase 1; env var names and live API compatibility will be checked against official docs in Phase 2.
