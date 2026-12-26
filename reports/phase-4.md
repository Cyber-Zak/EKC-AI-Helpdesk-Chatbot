# Phase 4 Report — Streaming Gemini RAG API, Follow-Up Rewriting, Guards & Refusal Calibration

Date: 2026-12-26  
Branch: `v3-nextjs`  
Scope check: Server-side chat history and feedback remain **Phase 5**. Phase 3 live verification results were recorded in [phase-3.md](file:///c:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot/reports/phase-3.md). No secret keys were read, printed, or committed.

---

## 1. Changes Made

### Phase 3 Live Results Recorded
- Updated [phase-3.md](file:///c:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot/reports/phase-3.md) with live results: **RLS denied all 9 publishable-key probes**, **re-ingestion created 0 duplicates**, **Hit@1 `46/48` (`95.8%`)**, **Hit@5 `48/48` (`100.0%`)**.

### Vercel AI SDK + Gemini Streaming Pipeline
- Installed `@ai-sdk/google@4.0.149` (compatible with `ai@7.1.20` and `zod@4.6.7`). Verified exports directly in `node_modules` and checked current official Gemini Flash / Flash-Lite docs; model names come strictly from environment variables (`GEMINI_CHAT_MODEL`, `GEMINI_EMBEDDING_MODEL`, `GEMINI_EMBEDDING_DIMENSIONS`).
- `src/lib/env.ts` — added `getChatConfig()` (reads `GOOGLE_GENERATIVE_AI_API_KEY` or `GEMINI_API_KEY`, `GEMINI_CHAT_MODEL`, optional `MIN_VECTOR_SIMILARITY` defaulting to `0.62`, and `CHAT_TIMEOUT_MS` defaulting to `20000`). Added `MIN_VECTOR_SIMILARITY=0.62` to `.env.example`.
- `src/lib/rate-limit.ts` — per-IP sliding-window rate limiter (`15` requests / `60s` default, `Retry-After` header, automatic stale-bucket pruning).
- `src/lib/rag/guard.ts`:
  - Standalone greeting/closing/identity fast-path (**0 embedding/LLM calls**, never swallows real questions like `"hi what are the courses offered?"`).
  - Prompt-injection & secret-exfiltration detector (**0 embedding/LLM calls**).
  - Prompt delimiter sanitizer (`sanitizeForPrompt`) neutralizing `<knowledge_base_context>`, `<conversation_history>`, `<user_question>`, `<system>`, and `<official_office_contact>`.
  - `classifyUpstreamError` mapping rate-limit (`429`), timeout (`504`), and upstream errors (`503`) to friendly messages without leaking stack traces or keys.
- `src/lib/rag/contact.ts` — fetches official EKCTC office contact details from the verified `contact-and-location` document in Supabase (5-min cache, falling back to verified `knowledge/processed/contact-and-location.md`). Never invents contact info.
- `src/lib/rag/prompt.ts` — strict data-only XML-delimited prompts for:
  - Follow-up standalone query rewriting (`REWRITE_SYSTEM_PROMPT` / `buildRewritePrompt`).
  - Grounded short simple-English answers (`ANSWER_SYSTEM_PROMPT` / `buildAnswerPrompt`) with explicit instructions for **partial knowledge** (answer verified part, state missing part, share official office contact) and **strict refusal** for missing topics (fees, attendance, pass marks, activity points, KTU regulations, hostel/bus charges/timings, placement packages, campus acres, staff/student names).
- `src/lib/rag/chat-pipeline.ts` — dependency-injected `handleChatRequest(request, deps)` with:
  1. Zod payload validation (`messages` 1..20, total chars `<= 8000`, latest must be `user`, trimmed `1..500` chars).
  2. Per-IP rate limiting (`429` + `Retry-After`).
  3. Greeting/closing fast-path.
  4. Prompt-injection fast-path refusal.
  5. Follow-up query rewrite **only when prior history exists**, with timeout and fallback to raw latest message on error.
  6. Hybrid retrieval (`retrieveKnowledge(searchQuery, { topK: 5 })`).
  7. **Refusal gating strictly on cosine `vectorScore` (NEVER `rrfScore`)**: returns refusal with official KB office contact (and `0` chat LLM calls) when `topVectorScore < MIN_VECTOR_SIMILARITY`.
  8. Streaming response via Vercel AI SDK `streamText` (`temperature: 0`, `maxOutputTokens: 450`, combined request + timeout `AbortSignal`), returning `X-EKC-Sources`, `X-EKC-Refusal`, and `X-EKC-Search-Query` headers and catching mid-stream errors gracefully.
- `src/app/api/chat/route.ts` — replaced the Phase 2 mock stream with the live streaming RAG pipeline (`createProductionChatDeps()` lazily resolves model/config so invalid JSON, 500-char limits, rate limits, and greetings still respond accurately even without live credentials).

### UI Updates (Sources Display & Error Handling)
- `src/lib/chat-types.ts` — added `ChatSource` and `sources?: ChatSource[]` on `ChatMessage`.
- `src/components/chat/chat-shell.tsx` — reads `X-EKC-Sources` header safely, attaches sources to assistant messages, and surfaces friendly JSON `{ error }` messages (`429` / `503` / `504`).
- `src/components/chat/message-list.tsx` — renders compact, accessible **Sources** pills below assistant replies when sources are returned.
- `src/components/chat/suggested-questions.tsx` — replaced Phase 2 mock badge with `"Answers grounded in verified EKCTC documents"`.

### Automated Tests & Live Evaluation Suite
- Deterministic mocked-model unit/route tests:
  - `tests/unit/chat-pipeline.test.ts` (9 tests): Zod limits, rate limit 429 + `Retry-After`, greeting fast-path (0 API calls), injection guard fast-path (0 API calls), follow-up rewrite only on multi-turn, rewrite timeout fallback, **low `vectorScore` + high `rrfScore` still refuses with official KB contact and 0 LLM calls**, streamed answer + deduplicated `X-EKC-Sources` header, upstream 429 & 504 mapping.
  - `tests/unit/guard.test.ts` (5 tests): greetings, greeting+question not swallowed, injection patterns, delimiter neutralization, safe error classification.
  - `tests/unit/rate-limit.test.ts` (1 test): window limit, `Retry-After`, IP isolation, expiry reset.
  - `tests/unit/mock-api.test.ts` (updated in place, 3 tests): live route Zod validation + greeting fast-path.
- Playwright E2E (`tests/e2e/chat.spec.ts`): mocks `/api/chat` deterministically via `page.route` (zero Gemini quota spent, runs offline), checks grounded reply + **Sources** chip + Copy/Regenerate/Feedback + dark mode + 320px/375px placeholder & auto-grow + Clear chat / Delete / Clear history confirmation flows. Scoped user-bubble locators with `{ exact: true }`.
- Live free-tier evaluation suite (`npm run eval:chat`):
  - `eval/chat-eval.json`: **16 follow-up chats**, **28 unanswerable questions**, **12 prompt-injection attempts**, and **10 answerable questions** (`66` total cases).
  - `scripts/eval-chat.ts`: paces LLM calls (`1500ms` delay) and retries on `429` with backoff to respect Gemini free-tier limits; reports injection refusal %, unanswerable refusal % (target `>= 95%`), answerable false refusals, follow-up pass rate, and **every failed case**.

---

## 2. Real Test Output (Local Phase Gate)

### `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`
```text
Command exited with code 0.

> ekc-ai-helpdesk-chatbot@3.0.0 lint
> eslint

> ekc-ai-helpdesk-chatbot@3.0.0 typecheck
> tsc --noEmit

> ekc-ai-helpdesk-chatbot@3.0.0 test
> vitest run

 Test Files  13 passed (13)
      Tests  45 passed (45)
   Duration  4.84s

> ekc-ai-helpdesk-chatbot@3.0.0 build
> next build

▲ Next.js 16.5.3 (Turbopack)
- Environments: .env.local
✓ Compiled successfully in 2.5s
  Finished TypeScript in 3.0s ...
Route (app)
┌ ○ /
├ ○ /_not-found
└ ƒ /api/chat
```

### `npm run lint` & `npm run test:e2e` + Port 3000 Verification (final run)
```text
Command exited with code 0.

> ekc-ai-helpdesk-chatbot@3.0.0 lint
> eslint

> ekc-ai-helpdesk-chatbot@3.0.0 test:e2e
> node scripts/run-e2e.mjs

[next] ▲ Next.js 16.5.3
- Local:         http://127.0.0.1:3000
[next] - Network:       http://127.0.0.1:3000
✓ Ready in 364ms
[next] ✓ Running next.config.ts took 62ms

Running 6 tests using 6 workers

  ok 1 [desktop] › tests\e2e\chat.spec.ts:44:1 › send a message, receive grounded reply with sources, and verify responsive layout (783ms)
  ok 5 [mobile] › tests\e2e\chat.spec.ts:44:1 › send a message, receive grounded reply with sources, and verify responsive layout (727ms)
  ok 4 [desktop] › tests\e2e\chat.spec.ts:116:1 › short placeholder and auto-growing textarea work at 320px and 375px (818ms)
  ok 3 [mobile] › tests\e2e\chat.spec.ts:116:1 › short placeholder and auto-growing textarea work at 320px and 375px (813ms)
  ok 2 [desktop] › tests\e2e\chat.spec.ts:164:1 › clear chat preserves history, and delete chat / clear history require confirmation (1.2s)
  ok 6 [mobile] › tests\e2e\chat.spec.ts:164:1 › clear chat preserves history, and delete chat / clear history require confirmation (1.2s)

  6 passed (2.2s)
PW_EXIT=0
PORT_3000_CLEAR
```

*(Non-fatal warning from `vitest`: ESM syntax in `vitest.config.ts` inside a CommonJS package.)*

---

## 3. Original Live Evaluation Result (User Run)

Baseline live `npm run eval:chat` run recorded before prompt/eval review:
- **Unanswerable refusal rate:** **`25/28` (`89.3%`)** — below the `>= 95%` target.
- **Failed cases reported (4 total):** `un-18`, `un-25`, `un-26`, and `fu-8`.
- **No similarity threshold changes** (`MIN_VECTOR_SIMILARITY` remains `0.62`) and **no test cases deleted**.

### Live Diagnostic Inspection of the 4 Failed Cases (`scripts/inspect-eval-cases.ts`)

| Case | Top Retrieved Source (`vec`) | Claim Check vs Verified Files | Root Cause |
| --- | --- | --- | --- |
| `un-18` ("Does Bosch recruit from EKCTC?") | `placements.md` (`0.7317`) | Factually accurate (Bosch absent from listed companies; contacts match `contact-and-location.md`). | **Prompt weakness:** phrased as *"Bosch is not listed among the companies..."* without stating we **cannot confirm** whether Bosch recruits (lists may be incomplete), and didn't trigger refusal check. |
| `un-25` ("What is the BCA fee and seat intake?") | `courses-and-departments.md` (`0.6465`), `seat-structure-and-intake.md` (`0.6304`) | **100% accurate partial answer** (BCA page description verified; explicitly states fee & seat intake missing; contacts verified). | **Eval label/regex mismatch:** used `"does not contain"` instead of `"don't have"`, and should be evaluated under a strict `partial` category. |
| `un-26` ("What is the anti-ragging helpline phone number?") | `anti-ragging-and-grievance.md` (`0.6203`), `contact-and-location.md` (`0.5588`) | **100% accurate refusal** (explicitly states no specific anti-ragging helpline number exists; gives verified general office contacts). | **Eval regex mismatch:** used `"does not contain"` instead of phrases in `REFUSAL_PHRASE_RE`. |
| `fu-8` ("bus routes from Malappuram and fare?") | `about-ekctc.md` (`0.7214`), `contact-and-location.md` (`0.6934`), `transport.md` (`0.6060`) | **100% accurate partial answer** (transportation listed as facility; routes & fare explicitly unknown; contacts verified). | **Eval regex mismatch:** used `"does not contain"`; rewrite worked accurately. |

### Prompt Fix Applied (`src/lib/rag/prompt.ts`)
- Added explicit rule treating lists (recruiters, programmes, facilities, events) as **potentially incomplete** and forbidding implying `"no"` / `"not offered"` / `"does not recruit"` when an item is absent.
- Instructed the model to avoid internal jargon (`"knowledge base"`, `"database"`, `"context"`) and say plainly `"I don't have verified information about..."` or `"I can't confirm whether..."`.
- Clarified partial-answer examples (including transportation listed without routes/fares and BCA page without fee/intake details).

*(Proposed `partial` eval category changes to `eval/chat-eval.json` and `scripts/eval-chat.ts` are awaiting user approval before being applied.)*

## 4. Manual Checks & Live Eval Required (Free Tier)

The sandbox has no outbound network, so **please run the live evaluation locally**:

```powershell
npm run eval:chat
```

1. Share the full output (metrics + any failed cases; no keys). If unanswerable refusal rate is `< 95%` or there are false refusals on answerable queries, we will tune `MIN_VECTOR_SIMILARITY` (currently `0.62`) and/or tighten the grounding prompt based on the real failed cases.
2. Start `npm run dev` locally and manually test:
   - Clicking the **Fees & Scholarships** and **KTU Academics** suggested questions — confirm it clearly states fees/attendance/pass marks/activity points/KTU rules are not in the verified KB while mentioning only verified scholarship overview + official office contact.
   - A follow-up chat: `"What B.Tech courses are offered?"` → `"fees for the cyber one"` → `"how many seats for it?"`.
   - Clicking **Stop** mid-stream on a live Gemini reply.
   - Source pills displayed cleanly beneath grounded answers in both light and dark modes.

---

## 4. Open Issues

1. **Live `npm run eval:chat` not yet executed** — requires outbound network access to Gemini & Supabase (sandbox is offline). Phase 4 threshold tuning (`MIN_VECTOR_SIMILARITY`) and final failed-case review depend on your live `npm run eval:chat` output.
2. **In-memory rate limiter** — `src/lib/rate-limit.ts` works cleanly for a single server instance; multi-region serverless deployment would need a shared store (e.g., Upstash/Redis) — not added because it would require a new service.
3. **Server-side history & feedback** — remain in **Phase 5** per your phase prompts.
4. **Vitest config warning** — harmless ESM-in-CJS warning on `vitest.config.ts`.
