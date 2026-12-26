# Phase 5 Report — Session-Isolated Supabase History, Feedback, Retry & Query Logging

Date: 2026-12-26  
Branch: `v3-nextjs`  
Scope check: No secret keys were read, printed, or committed. The `localStorage` chat history store has been completely replaced with Supabase persistence (only `color-scheme` dark-mode preference uses `localStorage`).

---

## 1. Changes Made

### Supabase Migrations
- `supabase/migrations/20261226000002_chat_history.sql` *(applied live by user)*:
  - `public.conversations`, `public.messages` (`on delete cascade`), `public.query_logs`, indexes, `ENABLE` + `FORCE ROW LEVEL SECURITY`, explicit `REVOKE ALL` from `public, anon, authenticated` on tables/sequences/default functions, and grants strictly to `service_role`.
- `supabase/migrations/20261226000003_query_logs_cascade.sql` *(optional DB-level defense-in-depth)*:
  - Alters `query_logs.conversation_id` and `query_logs.message_id` foreign keys from `ON DELETE SET NULL` to `ON DELETE CASCADE` (keeps RLS/revokes intact). Application code already deletes matching `query_logs` explicitly, so this migration is an extra safety net for direct SQL deletes.

### Anonymous httpOnly Session Cookie, PII Redaction & Ownership Store
- `src/lib/session.ts` — random UUID v4 token in `ekc_session_id` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=180 days`, `Secure` on HTTPS / non-localhost production); stores only its SHA-256 hash (`session_hash`) in Supabase.
- `src/lib/privacy.ts` — `redactQueryPii()` masks emails, phone numbers, Aadhaar, and PAN-like IDs before saving anonymized queries to `query_logs`.
- `src/lib/db/chat-store.ts` — `SupabaseChatHistoryStore`:
  - Checks ownership (`session_hash`) on every query.
  - **`deleteConversation()`** verifies ownership, **explicitly deletes matching `query_logs` rows for that `conversation_id`**, then deletes the conversation (cascading `messages`).
  - **`clearConversations()`** selects owned conversation IDs, **explicitly deletes matching `query_logs` rows (`in`)**, then deletes all owned conversations.
  - Auto-titles conversations from the first user message (max 48 chars + `…`).

### API Routes, Transient Retry & UI
- `src/app/api/conversations/route.ts` (`GET`, `DELETE`), `src/app/api/conversations/[id]/route.ts` (`GET`, `DELETE`), `src/app/api/feedback/route.ts` (`POST`), and `src/app/api/chat/route.ts` + `src/lib/rag/chat-pipeline.ts` (1 brief retry on transient `429`/`503`, `regenerate: true` replaces latest answer without duplicating user message, `retry: true` reuses trailing identical user message).
- `src/components/chat/chat-shell.tsx` — connected to `/api/conversations`, `/api/conversations/[id]`, `/api/chat`, and `/api/feedback` with Clear chat (preserves history), confirmed permanent Delete/Clear history, copy, suggestions, `en-IN` voice input, and friendly error banner with **Retry** button.

### Expanded RLS Verification (`scripts/verify-rls.ts`)
- Now runs **21 publishable-key probes**: full **`SELECT`, `INSERT`, `UPDATE`, `DELETE`** on `knowledge_documents`, `knowledge_chunks`, `conversations`, `messages`, and `query_logs`, plus **`RPC match_knowledge_chunks`**.

### Tests Added / Updated
- Unit tests (`tests/unit/`): `session.test.ts` (3), `privacy.test.ts` (1), `conversations.test.ts` (3 — including `query_logs` deletion order & ownership protection on `deleteConversation` and `clearConversations`), `supabase-migration.test.ts` (5).
- Playwright E2E (`tests/e2e/chat.spec.ts`, **5 tests × desktop & mobile = 10 runs**): send/sources/regenerate/feedback/reload persistence/`en-IN` voice input, `503` + Retry button without duplicate user message, `320px`/`375px` placeholder & auto-grow, Clear chat & confirmed Delete/Clear history, and cross-browser isolation (`404`).

---

## 2. Real Test Output

### Live `npm run test:rls` (all 21 publishable-key probes)
```text
Command exited with code 0.

> ekc-ai-helpdesk-chatbot@3.0.0 test:rls
> tsx scripts/verify-rls.ts

[DENIED (OK)] SELECT knowledge_documents — 42501: permission denied for table knowledge_documents
[DENIED (OK)] INSERT knowledge_documents — 42501: permission denied for table knowledge_documents
[DENIED (OK)] UPDATE knowledge_documents — 42501: permission denied for table knowledge_documents
[DENIED (OK)] DELETE knowledge_documents — 42501: permission denied for table knowledge_documents
[DENIED (OK)] SELECT knowledge_chunks — 42501: permission denied for table knowledge_chunks
[DENIED (OK)] INSERT knowledge_chunks — 42501: permission denied for table knowledge_chunks
[DENIED (OK)] UPDATE knowledge_chunks — 42501: permission denied for table knowledge_chunks
[DENIED (OK)] DELETE knowledge_chunks — 42501: permission denied for table knowledge_chunks
[DENIED (OK)] RPC match_knowledge_chunks — 42501: permission denied for function match_knowledge_chunks
[DENIED (OK)] SELECT conversations — 42501: permission denied for table conversations
[DENIED (OK)] INSERT conversations — 42501: permission denied for table conversations
[DENIED (OK)] UPDATE conversations — 42501: permission denied for table conversations
[DENIED (OK)] DELETE conversations — 42501: permission denied for table conversations
[DENIED (OK)] SELECT messages — 42501: permission denied for table messages
[DENIED (OK)] INSERT messages — 42501: permission denied for table messages
[DENIED (OK)] UPDATE messages — 42501: permission denied for table messages
[DENIED (OK)] DELETE messages — 42501: permission denied for table messages
[DENIED (OK)] SELECT query_logs — 42501: permission denied for table query_logs
[DENIED (OK)] INSERT query_logs — 42501: permission denied for table query_logs
[DENIED (OK)] UPDATE query_logs — 42501: permission denied for table query_logs
[DENIED (OK)] DELETE query_logs — 42501: permission denied for table query_logs
RLS verification PASSED: all 21 publishable-key probes were denied.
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

 Test Files  16 passed (16)
      Tests  53 passed (53)
   Duration  6.29s

> ekc-ai-helpdesk-chatbot@3.0.0 build
> next build

▲ Next.js 16.5.3 (Turbopack)
- Environments: .env.local
✓ Compiled successfully in 935ms
  Finished TypeScript in 2.4s ...
Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /api/chat
├ ƒ /api/conversations
├ ƒ /api/conversations/[id]
└ ƒ /api/feedback

> ekc-ai-helpdesk-chatbot@3.0.0 test:e2e
> node scripts/run-e2e.mjs

[next] ▲ Next.js 16.5.3
- Local:         http://127.0.0.1:3000
- Network:       http://127.0.0.1:3000
✓ Ready in 393ms
[next] ✓ Running next.config.ts took 67ms

Running 10 tests using 8 workers

  ok  3 [desktop] › tests\e2e\chat.spec.ts:381:1 › 503 transient failure shows friendly error with Retry button without duplicating user message (760ms)
  ok  1 [desktop] › tests\e2e\chat.spec.ts:406:1 › short placeholder and auto-growing textarea work at 320px and 375px (854ms)
  ok  7 [mobile] › tests\e2e\chat.spec.ts:381:1 › 503 transient failure shows friendly error with Retry button without duplicating user message (970ms)
  ok  8 [mobile] › tests\e2e\chat.spec.ts:406:1 › short placeholder and auto-growing textarea work at 320px and 375px (1.0s)
  ok  5 [mobile] › tests\e2e\chat.spec.ts:274:1 › send, sources, regenerate, feedback, suggestions, reload persistence, and voice fallback (1.1s)
  ok  6 [desktop] › tests\e2e\chat.spec.ts:545:1 › separate browser context cannot list or read another browser's conversation (1.3s)
  ok  4 [desktop] › tests\e2e\chat.spec.ts:274:1 › send, sources, regenerate, feedback, suggestions, reload persistence, and voice fallback (1.4s)
  ok  2 [desktop] › tests\e2e\chat.spec.ts:454:1 › clear chat preserves history, and delete chat / clear history require confirmation (1.5s)
  ok 10 [mobile] › tests\e2e\chat.spec.ts:545:1 › separate browser context cannot list or read another browser's conversation (501ms)
  ok  9 [mobile] › tests\e2e\chat.spec.ts:454:1 › clear chat preserves history, and delete chat / clear history require confirmation (1.0s)

  10 passed (3.6s)
PW_EXIT=0
PORT_3000_CLEAR
```

*(Non-fatal warning from `vitest`: ESM syntax in `vitest.config.ts` inside a CommonJS package.)*

---

## 3. Manual Checks for You

1. *(Optional, recommended)* Run [20261226000003_query_logs_cascade.sql](file:///c:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot/supabase/migrations/20261226000003_query_logs_cascade.sql) in Supabase SQL Editor if you also want DB-level `ON DELETE CASCADE` on `query_logs` foreign keys for direct SQL deletes (app-layer deletion already runs right now).
2. With `npm run dev` locally, manually verify:
   - Deleting a single chat removes its rows from `conversations`, `messages`, **and** `query_logs`.
   - Clearing history removes all of that browser's rows from `conversations`, `messages`, **and** `query_logs` (leaving a second/Incognito browser's rows untouched).
   - Reloading restores saved conversations, messages, sources, and thumbs up/down feedback.

---

## 4. Open Issues

1. **Optional cascade migration (`20261226000003_query_logs_cascade.sql`)** has not yet been run in Supabase (not required for app-level deletion, recommended as DB-level defense-in-depth).
2. **Phase 4 `partial` eval category proposal** remains untouched awaiting your approval before updating `eval/chat-eval.json` and `scripts/eval-chat.ts`.
3. **Vitest config warning** — harmless ESM-in-CJS warning on `vitest.config.ts`.
