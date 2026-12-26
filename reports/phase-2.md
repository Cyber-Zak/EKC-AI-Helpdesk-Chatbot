# Phase 2 Report — Next.js App, Accessible Chat UI & Mock Streaming API

Date: 2026-12-26  
Branch: `v3-nextjs`

---

## 1. Changes Made

### Legacy Baseline Confirmed (`legacy/`)
- All old Python/HTML/training files were moved to `legacy/` during Phase 1 approval and confirmed runnable (`python -B check_data.py` and `python -B evaluate.py` produced identical baseline metrics: Keyword `0.612`/`0.649`, TF-IDF `0.888`/`0.898`, Hybrid `0.895`/`0.907`).
- No source code changes were needed inside `legacy/` (`legacy/backend/main.py` resolves `FRONTEND_DIR` dynamically via `Path(__file__).resolve().parents[1] / "frontend"`).

### Next.js + Tailwind v4 + shadcn/ui Scaffold
- `package.json`, `tsconfig.json` (`strict: true`, `noUncheckedIndexedAccess: true`), `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `components.json`, `vitest.config.ts`, `playwright.config.ts`, `tests/setup.ts`.
- Installed latest stable packages: `next@16.5.3`, `react@19.3.1`, `react-dom@19.3.1`, `tailwindcss@4.3.5`, `@tailwindcss/postcss@4.3.5`, `zod@4.6.7`, `ai@7.1.20`, `@ai-sdk/react@4.0.216`, `lucide-react@1.96.0`, `class-variance-authority`, `clsx`, `tailwind-merge`, `vitest@5.1.2`, `@testing-library/react@16.3.3`, `@testing-library/jest-dom`, `@testing-library/user-event@14.6.15`, `@playwright/test@1.66.1`.
- Copied EKC logo (without modifying `legacy/`) to `public/ekc-logo.png`.
- Added `playwright-report/` and `test-results/` to `.gitignore`.
- Added shadcn/ui primitives under `src/components/ui/` (`button.tsx`, `card.tsx`, `textarea.tsx`, `confirm-dialog.tsx`) and `src/lib/utils.ts`.

### Mock Streaming API (Phase 2 Preview)
- `src/lib/chat-types.ts` — shared types, `MAX_MESSAGE_LENGTH = 500`, and 6 safe suggested question cards.
- `src/lib/mock-responses.ts` — deterministic mock replies clearly prefixed `[Preview — Mock Response]`; intentionally avoids inventing any fees, dates, seat counts, contacts, rules, or placement figures.
- `src/app/api/chat/route.ts` — Zod-validated `POST /api/chat` returning a real chunked UTF-8 `ReadableStream` (`X-EKC-Mock-Stream: true`, `Cache-Control: no-cache, no-transform`, `X-Content-Type-Options: nosniff`) that respects `request.signal` aborts for Stop.

### Mobile-First Accessible Chat UI
- `src/app/layout.tsx` & `src/app/globals.css` — EKC brand color tokens (light & dark themes), `<meta name="color-scheme" content="light dark">` with inline FOUC-prevention script, high-contrast `:focus-visible` outlines, reduced-motion support, and themed native scrollbars.
- `src/components/ui/confirm-dialog.tsx` — accessible native modal `<dialog>` confirmation dialog (`aria-labelledby`, `aria-describedby`, Escape/Cancel/backdrop dismiss, default focus on Cancel).
- `src/components/chat/chat-shell.tsx` — main layout with skip link, header branding/logo, **Clear chat** button (starts a fresh empty conversation while keeping previous chats in history), `deleteConversation` handler (resets `activeId` when deleting the active chat), `localStorage`-backed history store (`useSyncExternalStore`, zero cascading-effect warnings), streaming fetch with `AbortController` Stop, Regenerate, Feedback toggle, and error banner.
- `src/components/chat/history-sidebar.tsx` — always-visible desktop `<aside>` sidebar + native modal `<dialog>` drawer on mobile (Escape and backdrop dismissal), per-conversation delete button (`Delete chat: <title>`), and confirmation dialogs required before **deleting a single chat** or **clearing all history**.
- `src/components/chat/suggested-questions.tsx` — empty-chat welcome screen with EKC logo badge, preview badge, and responsive suggested question cards.
- `src/components/chat/message-list.tsx` — semantic `<ol>` message list with distinct user/assistant bubbles, Copy, Regenerate (latest assistant reply), and thumbs up/down (`aria-pressed`) controls.
- `src/components/chat/typing-indicator.tsx` — animated three-dot indicator (`prefers-reduced-motion` safe) with `role="status"` announcement.
- `src/components/chat/copy-button.tsx` — Async Clipboard copy with legacy textarea fallback, separate sibling `role="status"` confirmation bubble (`Copied` / `Copy failed`), VoiceOver repeat announcement deduplication (`\u00A0`), and never disables the button during feedback.
- `src/components/chat/chat-composer.tsx` — labeled textarea with shorter mobile-safe placeholder `"Ask a question..."`, auto-grow up to `104px` (~4 lines) with vertical scrolling thereafter (`overflow-y: auto`), Enter-to-send / Shift+Enter newline, 500-char limit with inline alert, Send/Stop swap while streaming, `en-IN` voice input button (with graceful unsupported notice), and short privacy notice: *"Questions are stored anonymously to improve answers. Please don't share personal details."*
- `src/components/chat/theme-toggle.tsx` — two-state header toggle (`useSyncExternalStore`) respecting system preference initially, syncing `<meta name="color-scheme">` and `.dark` across tabs, and removing `localStorage` override when toggled back to match system.

### Automated Tests & Windows-Safe E2E Runner
- Unit/component tests (`tests/unit/`): `chat-composer.test.tsx` (5 — includes short placeholder and 4-line auto-grow cap/scroll), `typing-indicator.test.tsx` (1), `suggested-questions.test.tsx` (2), `copy-button.test.tsx` (2), `mock-api.test.ts` (3).
- E2E tests (`tests/e2e/chat.spec.ts`, 3 tests × `desktop` & `mobile` = 6 runs):
  1. Branding, suggestions, privacy notice, zero horizontal overflow, sidebar/drawer behavior, send & streamed mock reply, Copy/Regenerate/Feedback visibility, and dark mode toggle (message assertion scoped to `list "Conversation messages"`).
  2. Mobile widths **320px and 375px**: zero horizontal overflow, `"Ask a question..."` placeholder fits on a single line without clipping, textarea grows with multi-line text up to ~4 lines (`<= 112px`), then scrolls (`overflow-y: auto`).
  3. **Clear chat** starts a fresh conversation while keeping the previous one in history (reopenable); **Delete chat** opens confirmation (Cancel keeps it, Confirm removes only that chat); **Clear history** opens confirmation (Cancel keeps it, Confirm empties history). *(History-item button assertions use `exact: true` so they don't collide with `Delete chat: <title>`.)*
- `scripts/run-e2e.mjs` — spawns `next start -H 127.0.0.1 -p 3000` directly, waits for HTTP readiness, runs Playwright with `E2E_EXTERNAL_SERVER=1`, and kills the full Windows process tree (`taskkill /PID ... /T /F`) in `finally` so Playwright exits cleanly with no leftover server on port 3000.

*Implementation note:* Patterns for the dark-mode toggle, copy-button status region, native modal dialogs/mobile drawer, and semantic accessibility landmarks were guided by **Modern Web Guidance**.

---

## 2. Real Test Output

### `npm run lint`, `npm run typecheck`, `npm test` (Vitest) & `npm run build`
```text
Command exited with code 0.

> ekc-ai-helpdesk-chatbot@3.0.0 lint
> eslint


> ekc-ai-helpdesk-chatbot@3.0.0 typecheck
> tsc --noEmit


> ekc-ai-helpdesk-chatbot@3.0.0 test
> vitest run

(!) Your Vite config uses features that are unsupported by `configLoader: 'native'`, which is planned to become the default in a future major version of Vite:
  - ESM syntax in a file loaded as CommonJS (vitest.config.ts:1:1). Use a `.mjs` extension or set `"type": "module"` in the closest package.json
Set `VITE_CONFIG_NATIVE_IGNORE_WARNING=true` to suppress this warning.

 RUN  v5.1.2 C:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot

 ✓ tests/unit/typing-indicator.test.tsx (1 test) 102ms
 ✓ tests/unit/copy-button.test.tsx (2 tests) 206ms
 ✓ tests/unit/suggested-questions.test.tsx (2 tests) 218ms
 ✓ tests/unit/mock-api.test.ts (3 tests) 566ms
   ✓ POST /api/chat (Phase 2 mock stream) (3)
     ✓ streams a preview mock reply for valid questions without inventing fee figures 559ms
 ✓ tests/unit/chat-composer.test.tsx (5 tests) 635ms

 Test Files  5 passed (5)
      Tests  13 passed (13)
   Start at  13:31:47
   Duration  3.06s

> ekc-ai-helpdesk-chatbot@3.0.0 build
> next build

▲ Next.js 16.5.3 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 59ms

  Creating an optimized production build ...
✓ Compiled successfully in 831ms
  Running TypeScript ...
  Finished TypeScript in 2.1s ...
  Collecting page data using 5 workers ...
  Generating static pages using 5 workers (0/4) ...
  Generating static pages using 5 workers (1/4)
  Generating static pages using 5 workers (2/4)
  Generating static pages using 5 workers (3/4)
✓ Generating static pages using 5 workers (4/4) in 155ms
  Finalizing page optimization ...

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
✓ Ready in 371ms
[next] ✓ Running next.config.ts took 63ms

Running 6 tests using 6 workers

  ok 3 [desktop] › tests\e2e\chat.spec.ts:86:1 › short placeholder and auto-growing textarea work at 320px and 375px (786ms)
  ok 5 [mobile] › tests\e2e\chat.spec.ts:86:1 › short placeholder and auto-growing textarea work at 320px and 375px (824ms)
  ok 6 [desktop] › tests\e2e\chat.spec.ts:18:1 › send a message, receive streamed mock reply, and verify responsive layout (1.5s)
  ok 1 [mobile] › tests\e2e\chat.spec.ts:18:1 › send a message, receive streamed mock reply, and verify responsive layout (1.7s)
  ok 2 [desktop] › tests\e2e\chat.spec.ts:136:1 › clear chat preserves history, and delete chat / clear history require confirmation (2.6s)
  ok 4 [mobile] › tests\e2e\chat.spec.ts:136:1 › clear chat preserves history, and delete chat / clear history require confirmation (2.8s)

  6 passed (3.6s)
PW_EXIT=0
PORT_3000_CLEAR
```

---

## 3. Manual Checks & Checks Not Covered by Automated Tests

Automated tests do **not** currently cover the following — please verify manually with `npm run dev` (run outside the sandbox to open in your browser):
1. **Visual design & contrast** in both light and dark modes (EKC logo badge appearance, bubble contrast, border visibility, dark-mode input readability, confirmation dialog styling).
2. **Mid-stream Stop button** in a live browser (click Stop mid-sentence and confirm partial text stays and no orphaned request error appears).
3. **Regenerate response** flow (verify latest assistant reply is replaced with a fresh streamed reply without duplicating the user message).
4. **History persistence across full page reloads** and deleting the **currently active** chat (Clear chat preserving history and Delete/Clear confirmation flows are covered by Playwright).
5. **Thumbs up / thumbs down toggle** state (visual highlight and un-toggling). *(DB persistence is added in Phase 4.)*
6. **Clicking a suggested question card** end-to-end in the live browser (covered by Vitest component test, not yet in Playwright).
7. **Voice input (`en-IN`)** on a real browser supporting Web Speech API (Chrome/Edge) and graceful fallback message on unsupported browsers (Firefox).
8. **Screen-reader testing** (NVDA / Narrator / VoiceOver) for typing indicator, copy confirmation bubble, keyboard-only Tab/Shift+Tab/Escape order, confirmation dialog focus return, and mobile drawer focus return.
9. **Real mobile device UX** (iOS Safari / Android Chrome virtual keyboard resize, `dvh` height, touch targets, backdrop tap/Escape drawer dismissal, smooth textarea scrolling past 4 lines).
10. **Cross-tab dark mode sync** and OS system preference switching when no manual override is saved.
11. **Clipboard copy over real browser permissions / HTTPS** and repeated consecutive copies.

---

## 4. Open Issues

1. **Mock streaming & localStorage only:** Phase 2 intentionally uses a plain `ReadableStream` mock API and browser `localStorage` for chat history. Database migrations, validator updates to accept `verified: true`, and verified-only KB ingestion belong to **Phase 3**; real Vercel AI SDK + Gemini streaming, query logging, and server-side feedback/history APIs belong to **Phase 4**.
2. **Vitest native-config warning:** `vitest.config.ts` triggers a harmless Vite warning about ESM syntax in a CommonJS package (no `"type": "module"` in `package.json`). Can be switched to `vitest.config.mts` in a later cleanup if desired.
3. **ESLint 9 deprecation warning:** `npm install` printed a deprecation notice for ESLint 9 (`eslint-config-next@16.5.3` uses it cleanly with zero lint errors).
4. **E2E standalone `webServer` teardown on Windows:** Running Playwright directly (`npx playwright test`) with its built-in `webServer` hung on Windows teardown inside this environment; `npm run test:e2e` avoids this via `scripts/run-e2e.mjs`.
5. **Unverified knowledge base:** All 24 files in `knowledge/processed/` remain `verified: false` pending your confirmations in [knowledge-issues.md](file:///c:/Users/Zakariya/Documents/dev/EKC-AI-Helpdesk-Chatbot/reports/knowledge-issues.md).
