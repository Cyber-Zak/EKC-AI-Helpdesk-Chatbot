# Phase 6 Report — Security, Accessibility, Mobile Audit, README & Final Gate

Date: 2026-12-26  
Branch: `v3-nextjs`  
Scope check: Vercel deployment and shared distributed rate limiting were intentionally skipped and documented under **Future Work** in [README.md](file:///c:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot/README.md).

---

## 1. Critical Security Finding & Remediation

> [!CAUTION]
> **Exposed credentials found in `.env.example` and Git commit `719058c` (`Phase 3: RAG knowledge base`).**  
> During the Phase 6 secret scan, real values were found inside tracked `.env.example` for `GOOGLE_GENERATIVE_AI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SECRET_KEY` (no key values are printed here).  
> - **Branch status:** `v3-nextjs` has **no remote tracking branch** configured (`origin/main` points to `faf33c7`, prior to v3). Confirm on GitHub directly whether `v3-nextjs` was ever pushed.  
> - **Immediate fix applied:** `.env.example` was scrubbed to blank placeholders (also fixing the accidentally concatenated `MIN_VECTOR_SIMILARITY` line). Workspace secret re-scan confirms **`0` secret hits**.  
> - **Required manual action (do NOT skip):**  
>   1. **Rotate both secret keys immediately** in Google AI Studio (`GOOGLE_GENERATIVE_AI_API_KEY`) and Supabase Dashboard (`SUPABASE_SECRET_KEY`).  
>   2. Update your local `.env.local` with the rotated keys.  
>   3. Before pushing `v3-nextjs` to a remote repository, rewrite local Git history (e.g., `git filter-repo` or BFG) to purge `.env.example` from commit `719058c`. *(No history rewriting or force-pushing was run automatically.)*

---

## 2. Security, Accessibility & Mobile Layout Audit

### Security Checklist
- **Secrets (post-remediation):** Workspace scan excluding `.env.local`, `knowledge/raw/`, `legacy/`, and deps reports **`0` secret hits**. All secret env vars (`GOOGLE_GENERATIVE_AI_API_KEY`, `SUPABASE_SECRET_KEY`) remain strictly server-side in `src/lib/env.ts` and `src/lib/db/supabase-admin.ts`.
- **Ownership & RLS:** Every API route (`/api/chat`, `/api/conversations`, `/api/conversations/[id]`, `/api/feedback`) validates `ekc_session_id` (`HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS/non-localhost), hashes it with SHA-256, and checks `session_hash` ownership on every query. Live `npm run test:rls` denied **`21/21` publishable-key probes** (`42501`). Deleting a chat or clearing history deletes `query_logs` rows as well.
- **XSS:** Zero `innerHTML`, `eval()`, or `new Function()` usage. React renders all user/assistant text safely (escaped text nodes). The single `dangerouslySetInnerHTML` in `src/app/layout.tsx` is a static inline theme-init constant with zero user input.
- **HTTP Security Headers:** Added `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, and `Permissions-Policy: camera=(), geolocation=(), microphone=(self)` in [next.config.ts](file:///c:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot/next.config.ts).
- **Rate Limits:** Per-IP sliding-window rate limiter on `POST /api/chat` (`15` req/min with `Retry-After`). Multi-instance shared rate limiting deferred to Future Work.
- **`npm audit`:** **`found 0 vulnerabilities`**.
- **Personal Names & Git History Scan (36 commits scanned):**
  - Workspace scan (excluding `legacy/`, `knowledge/raw/`): `0` personal names. Two intentional hits for `zollege` exist only inside the domain blocklist (`scripts/validate_knowledge.py`) and its unit test (`scripts/test_validate_knowledge.py`), plus commit `2920a23` adding that blocklist (no student full name exists).
  - Secret hits in Git history: `1` (`719058c`, `.env.example`) — addressed in Section 1 above.

### Accessibility & Mobile QA
- Landmarks (`header`, `aside`, `main`, `nav`), skip link (`Skip to chat`), single `<h1>`, explicit `<label htmlFor>`, `aria-live`/`role="status"` typing indicator and copy-confirmation bubble outside `<button>`, `aria-pressed` feedback buttons, native `<dialog>` mobile drawer and confirmation modals with Escape/backdrop dismiss and Cancel autofocus, high-contrast `:focus-visible` outlines, and `prefers-reduced-motion` support.
- Added visible required notice in `src/components/chat/chat-composer.tsx`: **"Unofficial student project. Confirm details with the college office."** (covered by both Vitest and Playwright assertions).
- **Visual screenshot inspection catch & fix:** Inspecting `docs/screenshots/mobile-home.png` revealed `scrollEndRef.scrollIntoView()` ran on initial empty-state mount (`messages.length === 0`), scrolling the mobile viewport slightly past the EKC logo badge. Guarded with `if (messages.length === 0) return;` in `src/components/chat/chat-shell.tsx`, rebuilt, and re-captured all 3 screenshots.

---

## 3. Changes Made in Phase 6

- Scrubbed `.env.example` to blank placeholders (fixed `MIN_VECTOR_SIMILARITY` line).
- Added security headers to [next.config.ts](file:///c:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot/next.config.ts).
- Added visible `"Unofficial student project. Confirm details with the college office."` notice in [chat-composer.tsx](file:///c:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot/src/components/chat/chat-composer.tsx) and asserted it in `tests/unit/chat-composer.test.tsx` & `tests/e2e/chat.spec.ts`.
- Fixed initial empty-state auto-scroll bug on mobile in [chat-shell.tsx](file:///c:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot/src/components/chat/chat-shell.tsx).
- Added [capture-screenshots.mjs](file:///c:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot/scripts/capture-screenshots.mjs) and captured `docs/screenshots/desktop-light.png`, `docs/screenshots/desktop-dark.png`, and `docs/screenshots/mobile-home.png`.
- Rewrote [README.md](file:///c:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot/README.md) with features, Mermaid architecture diagram, setup steps, screenshots, measured test results (v2.1 baseline + Phases 3–6), and Future Work (Vercel deployment, shared rate limiting, missing verified college docs, Phase 4 `partial` eval category, and Git history cleanup after key rotation).

---

## 4. Real Test Output (Final Phase 6 Gate)

### `npm audit`
```text
Command exited with code 0.
found 0 vulnerabilities
```

### `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `capture-screenshots.mjs`, `npm run test:e2e`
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
   Duration  7.18s

> ekc-ai-helpdesk-chatbot@3.0.0 build
> next build

▲ Next.js 16.5.3 (Turbopack)
- Environments: .env.local
✓ Compiled successfully in 896ms
  Finished TypeScript in 2.3s ...
Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /api/chat
├ ƒ /api/conversations
├ ƒ /api/conversations/[id]
└ ƒ /api/feedback

Captured 3 screenshots to docs/screenshots/

> ekc-ai-helpdesk-chatbot@3.0.0 test:e2e
> node scripts/run-e2e.mjs

  10 passed (3.6s)
PW_EXIT=0
PORT_3000_CLEAR
```

*(Non-fatal warning from `vitest`: ESM syntax in `vitest.config.ts` inside a CommonJS package.)*

---

## 5. Manual Checks for You

1. **URGENT:** Rotate `GOOGLE_GENERATIVE_AI_API_KEY` and `SUPABASE_SECRET_KEY`, update `.env.local`, confirm whether `v3-nextjs` was ever pushed to GitHub, and purge `.env.example` from commit `719058c` before pushing.
2. *(Optional)* Run `supabase/migrations/20261226000003_query_logs_cascade.sql` in Supabase SQL Editor if you want DB-level cascade alongside app-layer deletion.
3. Open `README.md` preview to verify the Mermaid diagram and 3 screenshots render cleanly on your viewer.
4. Decide whether to apply the proposed Phase 4 `partial` category edits (`eval/chat-eval.json` & `scripts/eval-chat.ts`) and re-run `npm run eval:chat`.
