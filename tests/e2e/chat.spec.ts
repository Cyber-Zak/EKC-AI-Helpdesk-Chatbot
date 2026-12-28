import { test, expect, type BrowserContext, type Page } from "@playwright/test";

interface StoredMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  sources: Array<{ slug: string; title: string; heading: string; sourceDate: string }>;
  feedback?: "up" | "down";
}

interface StoredConv {
  id: string;
  sessionId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: StoredMsg[];
}

class MockBackend {
  conversations = new Map<string, StoredConv>();
  private counter = 0;
  private genCounter = 0;
  failNextChatWith503 = false;

  private makeId(prefix: string) {
    this.counter += 1;
    return `${prefix}-${String(this.counter).padStart(4, "0")}-4000-8000-000000000000`;
  }

  private getSessionId(header: string | undefined): string | null {
    if (!header) return null;
    for (const part of header.split(";")) {
      const [k, v] = part.split("=");
      if (k?.trim() === "ekc_session_id" && v) return decodeURIComponent(v.trim());
    }
    return null;
  }

  async install(context: BrowserContext, fixedSessionId: string) {
    await context.route("**/api/**", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const method = req.method();
      const cookieSid = this.getSessionId(req.headers()["cookie"]) ?? fixedSessionId;
      const setCookie = { "Set-Cookie": `ekc_session_id=${fixedSessionId}; Path=/; HttpOnly; SameSite=Lax` };

      // GET /api/conversations
      if (url.pathname === "/api/conversations" && method === "GET") {
        const list = [...this.conversations.values()]
          .filter((c) => c.sessionId === cookieSid)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .map(({ id, title, createdAt, updatedAt }) => ({ id, title, createdAt, updatedAt }));
        await route.fulfill({
          status: 200,
          headers: { "Content-Type": "application/json", ...setCookie },
          body: JSON.stringify({ conversations: list }),
        });
        return;
      }

      // DELETE /api/conversations
      if (url.pathname === "/api/conversations" && method === "DELETE") {
        let deleted = 0;
        for (const [id, conv] of this.conversations.entries()) {
          if (conv.sessionId === cookieSid) {
            this.conversations.delete(id);
            deleted += 1;
          }
        }
        await route.fulfill({
          status: 200,
          headers: { "Content-Type": "application/json", ...setCookie },
          body: JSON.stringify({ deleted }),
        });
        return;
      }

      // GET/DELETE /api/conversations/:id
      const convMatch = /^\/api\/conversations\/([^/]+)$/.exec(url.pathname);
      if (convMatch) {
        const id = decodeURIComponent(convMatch[1]!);
        const conv = this.conversations.get(id);
        if (!conv || conv.sessionId !== cookieSid) {
          await route.fulfill({
            status: 404,
            headers: { "Content-Type": "application/json", ...setCookie },
            body: JSON.stringify({ error: "Conversation not found." }),
          });
          return;
        }
        if (method === "GET") {
          await route.fulfill({
            status: 200,
            headers: { "Content-Type": "application/json", ...setCookie },
            body: JSON.stringify({
              conversation: {
                id: conv.id,
                title: conv.title,
                createdAt: conv.createdAt,
                updatedAt: conv.updatedAt,
                messages: conv.messages,
              },
            }),
          });
          return;
        }
        if (method === "DELETE") {
          this.conversations.delete(id);
          await route.fulfill({
            status: 200,
            headers: { "Content-Type": "application/json", ...setCookie },
            body: JSON.stringify({ deleted: true }),
          });
          return;
        }
      }

      // POST /api/feedback
      if (url.pathname === "/api/feedback" && method === "POST") {
        const body = req.postDataJSON() as { messageId: string; helpful: boolean | null };
        for (const conv of this.conversations.values()) {
          if (conv.sessionId !== cookieSid) continue;
          const msg = conv.messages.find((m) => m.id === body.messageId && m.role === "assistant");
          if (msg) {
            msg.feedback = body.helpful === null ? undefined : body.helpful ? "up" : "down";
            await route.fulfill({
              status: 200,
              headers: { "Content-Type": "application/json", ...setCookie },
              body: JSON.stringify({ saved: true }),
            });
            return;
          }
        }
        await route.fulfill({
          status: 404,
          headers: { "Content-Type": "application/json", ...setCookie },
          body: JSON.stringify({ error: "Message not found." }),
        });
        return;
      }

      // POST /api/chat
      if (url.pathname === "/api/chat" && method === "POST") {
        const body = req.postDataJSON() as {
          conversationId?: string;
          regenerate?: boolean;
          retry?: boolean;
          messages: Array<{ role: "user" | "assistant"; content: string }>;
        };
        const question = body.messages.at(-1)?.content?.trim() ?? "";
        const now = new Date().toISOString();

        let conv: StoredConv | undefined;
        if (body.conversationId) {
          conv = this.conversations.get(body.conversationId);
          if (!conv || conv.sessionId !== cookieSid) {
            await route.fulfill({
              status: 404,
              headers: { "Content-Type": "application/json", ...setCookie },
              body: JSON.stringify({ error: "Conversation not found." }),
            });
            return;
          }
        } else {
          const id = this.makeId("10000000");
          conv = {
            id,
            sessionId: cookieSid,
            title: question.length > 48 ? `${question.slice(0, 48)}…` : question,
            createdAt: now,
            updatedAt: now,
            messages: [],
          };
          this.conversations.set(id, conv);
        }

        let userMsgId = "";
        if (body.regenerate) {
          if (conv.messages.at(-1)?.role === "assistant") {
            conv.messages.pop();
          }
          userMsgId = conv.messages.at(-1)?.id ?? "";
        } else if (
          body.retry &&
          conv.messages.at(-1)?.role === "user" &&
          conv.messages.at(-1)?.content === question
        ) {
          userMsgId = conv.messages.at(-1)!.id;
        } else {
          userMsgId = this.makeId("20000000");
          conv.messages.push({
            id: userMsgId,
            role: "user",
            content: question,
            createdAt: now,
            sources: [],
          });
        }
        conv.updatedAt = now;

        if (this.failNextChatWith503) {
          this.failNextChatWith503 = false;
          await route.fulfill({
            status: 503,
            headers: { "Content-Type": "application/json", ...setCookie },
            body: JSON.stringify({
              error: "Sorry, the helpdesk service is temporarily unavailable. Please try again shortly.",
              conversationId: conv.id,
              conversationTitle: conv.title,
              userMessageId: userMsgId,
            }),
          });
          return;
        }

        this.genCounter += 1;
        const assistantMsgId = this.makeId("30000000");
        const sources = [
          {
            slug: "courses-and-departments",
            title: "Courses and Departments",
            heading: "B.Tech Programmes",
            sourceDate: "2026-12-26",
          },
        ];
        const reply = `Verified answer #${this.genCounter} for: ${question}`;
        conv.messages.push({
          id: assistantMsgId,
          role: "assistant",
          content: reply,
          createdAt: now,
          sources,
        });

        await route.fulfill({
          status: 200,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "X-EKC-Refusal": "false",
            "X-EKC-Conversation-Id": conv.id,
            "X-EKC-Conversation-Title": encodeURIComponent(conv.title),
            "X-EKC-User-Message-Id": userMsgId,
            "X-EKC-Message-Id": assistantMsgId,
            "X-EKC-Sources": encodeURIComponent(JSON.stringify(sources)),
            ...setCookie,
          },
          body: reply,
        });
        return;
      }

      await route.continue();
    });
  }
}

async function sendAndWaitForReply(page: Page, question: string) {
  const input = page.getByLabel(/ask a question about ekctc/i);
  await input.fill(question);
  await page.getByRole("button", { name: /send message/i }).click();

  await expect(
    page
      .getByRole("list", { name: /conversation messages/i })
      .getByText(question, { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /copy response/i }).last()
  ).toBeVisible({ timeout: 10_000 });
}

test("send, sources, regenerate, feedback, suggestions, reload persistence, and voice fallback", async ({
  page,
  isMobile,
}) => {
  const backend = new MockBackend();
  await backend.install(page.context(), "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  await page.goto("/");

  // Branding, suggested questions, and privacy notice visible on empty state.
  await expect(page.getByRole("heading", { name: /ekc ai helpdesk/i })).toBeVisible();
  await expect(page.getByText(/questions are stored anonymously/i)).toBeVisible();
  await expect(
    page.getByText(/unofficial student project\. confirm details with the college office\./i)
  ).toBeVisible();

  // No horizontal overflow.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(overflow).toBe(false);

  // Clicking a suggested question card sends & receives a grounded reply with sources.
  await page.getByRole("button", { name: /courses/i }).click();
  await expect(
    page.getByLabel("Sources").getByText("Courses and Departments")
  ).toBeVisible();

  // Regenerate replaces latest answer without duplicating user message.
  const userMsgList = page.getByRole("list", { name: /conversation messages/i });
  await expect(
    userMsgList.getByText("What engineering branches are offered at EKCTC?", { exact: true })
  ).toHaveCount(1);

  await page.getByRole("button", { name: /regenerate response/i }).click();
  await expect(page.getByText(/Verified answer #2/i)).toBeVisible();
  await expect(
    userMsgList.getByText("What engineering branches are offered at EKCTC?", { exact: true })
  ).toHaveCount(1);

  // Thumbs up feedback persists across reload.
  const helpfulBtn = page.getByRole("button", { name: /mark response helpful/i });
  await helpfulBtn.click();
  await expect(helpfulBtn).toHaveAttribute("aria-pressed", "true");

  // Reload page -> history survives in sidebar/drawer and reopens with saved feedback!
  await page.reload();
  const openHistoryIfMobile = async () => {
    if (isMobile) {
      await page.getByRole("button", { name: /open chat history/i }).click();
      await expect(page.getByRole("dialog", { name: /chat history/i })).toBeVisible();
    }
  };
  const historyScope = () =>
    isMobile
      ? page.getByRole("dialog", { name: /chat history/i })
      : page.getByRole("complementary");

  await openHistoryIfMobile();
  await historyScope()
    .getByRole("button", { name: "What engineering branches are offered at EKCTC?", exact: true })
    .click();
  await expect(page.getByText(/Verified answer #2/i)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /mark response helpful/i })
  ).toHaveAttribute("aria-pressed", "true");

  // Dark mode toggle updates root state.
  const toggle = page.getByRole("button", { name: /switch to (dark|light) mode/i });
  const initialDark = await page.evaluate(() =>
    document.documentElement.classList.contains("dark")
  );
  await toggle.click();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.classList.contains("dark"))
    )
    .toBe(!initialDark);

  // Voice input (en-IN) populates the input when SpeechRecognition fires a result.
  await page.evaluate(() => {
    const w = window as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
      __ekcLastVoiceLang?: string;
    };
    class MockSR {
      lang = "";
      interimResults = false;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onresult: ((e: { results: Array<Array<{ transcript: string }>> }) => void) | null = null;
      start() {
        w.__ekcLastVoiceLang = this.lang;
        this.onstart?.();
        this.onresult?.({ results: [[{ transcript: "Hostel facilities?" }]] });
        this.onend?.();
      }
      stop() {
        this.onend?.();
      }
    }
    w.SpeechRecognition = MockSR;
    w.webkitSpeechRecognition = MockSR;
  });
  await page.getByRole("button", { name: /start voice input/i }).click();
  await expect(page.getByLabel(/ask a question about ekctc/i)).toHaveValue("Hostel facilities?");
  expect(
    await page.evaluate(() => (window as unknown as { __ekcLastVoiceLang?: string }).__ekcLastVoiceLang)
  ).toBe("en-IN");
});

test("503 transient failure shows friendly error with Retry button without duplicating user message", async ({
  page,
}) => {
  const backend = new MockBackend();
  await backend.install(page.context(), "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  backend.failNextChatWith503 = true;

  await page.goto("/");
  const input = page.getByLabel(/ask a question about ekctc/i);
  await input.fill("Where is EKCTC?");
  await page.getByRole("button", { name: /send message/i }).click();

  await expect(
    page.getByRole("main").getByRole("alert")
  ).toContainText(/temporarily unavailable/i);
  const retryBtn = page.getByRole("button", { name: /^retry$/i });
  await expect(retryBtn).toBeVisible();

  await retryBtn.click();
  await expect(page.getByText(/Verified answer #1 for: Where is EKCTC\?/i)).toBeVisible();
  await expect(
    page.getByRole("list", { name: /conversation messages/i }).getByText("Where is EKCTC?", { exact: true })
  ).toHaveCount(1);
});

test("short placeholder and auto-growing textarea work at 320px and 375px", async ({
  page,
}) => {
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/");

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow, `horizontal overflow at ${width}px`).toBe(false);

    const input = page.getByLabel(/ask a question about ekctc/i);
    await expect(input).toHaveAttribute("placeholder", "Ask a question...");

    const initialHeight = await input.evaluate((el) => el.getBoundingClientRect().height);
    expect(initialHeight).toBeLessThanOrEqual(48);

    const placeholderFits = await input.evaluate((el) => {
      const style = getComputedStyle(el);
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return true;
      ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const textWidth = ctx.measureText(el.getAttribute("placeholder") ?? "").width;
      const innerWidth =
        el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      return textWidth <= innerWidth;
    });
    expect(placeholderFits, `placeholder clipped at ${width}px`).toBe(true);

    await input.fill("Line 1\nLine 2\nLine 3");
    const grownHeight = await input.evaluate((el) => el.getBoundingClientRect().height);
    expect(grownHeight).toBeGreaterThan(initialHeight);
    expect(grownHeight).toBeLessThanOrEqual(112);

    await input.fill("Line 1\nLine 2\nLine 3\nLine 4\nLine 5\nLine 6\nLine 7\nLine 8");
    const cappedMetrics = await input.evaluate((el) => ({
      height: el.getBoundingClientRect().height,
      scrollHeight: el.scrollHeight,
      overflowY: getComputedStyle(el).overflowY,
    }));
    expect(cappedMetrics.height).toBeLessThanOrEqual(112);
    expect(cappedMetrics.scrollHeight).toBeGreaterThan(cappedMetrics.height);
    expect(cappedMetrics.overflowY).toBe("auto");
  }
});

test("clear chat preserves history, and delete chat / clear history require confirmation", async ({
  page,
  isMobile,
}) => {
  const backend = new MockBackend();
  await backend.install(page.context(), "cccccccc-cccc-4ccc-8ccc-cccccccccccc");

  const openHistoryIfMobile = async () => {
    if (isMobile) {
      await page.getByRole("button", { name: /open chat history/i }).click();
      await expect(page.getByRole("dialog", { name: /chat history/i })).toBeVisible();
    }
  };
  const historyScope = () =>
    isMobile
      ? page.getByRole("dialog", { name: /chat history/i })
      : page.getByRole("complementary");

  await page.goto("/");

  await sendAndWaitForReply(page, "Hostel question");
  await page.getByRole("button", { name: /clear chat/i }).click();

  await expect(page.getByRole("heading", { name: /ekc ai helpdesk/i })).toBeVisible();
  await openHistoryIfMobile();
  await expect(
    historyScope().getByRole("button", { name: "Hostel question", exact: true })
  ).toBeVisible();
  await historyScope()
    .getByRole("button", { name: "Hostel question", exact: true })
    .click();
  await expect(
    page
      .getByRole("list", { name: /conversation messages/i })
      .getByText("Hostel question", { exact: true })
  ).toBeVisible();

  await page.getByRole("button", { name: /clear chat/i }).click();
  await sendAndWaitForReply(page, "Library question");

  await openHistoryIfMobile();
  await historyScope()
    .getByRole("button", { name: "Delete chat: Hostel question" })
    .click();
  const deleteDialog = page.getByRole("dialog", { name: /delete this chat\?/i });
  await expect(deleteDialog).toBeVisible();
  await deleteDialog.getByRole("button", { name: /cancel/i }).click();
  await expect(deleteDialog).toBeHidden();

  await openHistoryIfMobile();
  await expect(
    historyScope().getByRole("button", { name: "Hostel question", exact: true })
  ).toBeVisible();

  await historyScope()
    .getByRole("button", { name: "Delete chat: Hostel question" })
    .click();
  await expect(deleteDialog).toBeVisible();
  await deleteDialog.getByRole("button", { name: /delete chat/i }).click();
  await expect(deleteDialog).toBeHidden();

  await openHistoryIfMobile();
  await expect(
    historyScope().getByRole("button", { name: "Hostel question", exact: true })
  ).toHaveCount(0);
  await expect(
    historyScope().getByRole("button", { name: "Library question", exact: true })
  ).toBeVisible();

  await historyScope().getByRole("button", { name: /clear history/i }).click();
  const clearDialog = page.getByRole("dialog", { name: /clear all chat history\?/i });
  await expect(clearDialog).toBeVisible();
  await clearDialog.getByRole("button", { name: /cancel/i }).click();
  await expect(clearDialog).toBeHidden();

  await openHistoryIfMobile();
  await expect(
    historyScope().getByRole("button", { name: "Library question", exact: true })
  ).toBeVisible();

  await historyScope().getByRole("button", { name: /clear history/i }).click();
  await expect(clearDialog).toBeVisible();
  await clearDialog.getByRole("button", { name: /clear history/i }).click();
  await expect(clearDialog).toBeHidden();

  await openHistoryIfMobile();
  await expect(
    historyScope().getByText(/your previous conversations will appear here/i)
  ).toBeVisible();
});

test("separate browser context cannot list or read another browser's conversation", async ({
  browser,
  isMobile,
}) => {
  const backend = new MockBackend();
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();

  await backend.install(ctxA, "dddddddd-dddd-4ddd-8ddd-dddddddddddd");
  await backend.install(ctxB, "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee");

  const pageA = await ctxA.newPage();
  await pageA.goto("/");
  await sendAndWaitForReply(pageA, "Browser A private question");
  const convIdA = [...backend.conversations.keys()][0]!;

  const pageB = await ctxB.newPage();
  await pageB.goto("/");

  if (isMobile) {
    await pageB.getByRole("button", { name: /open chat history/i }).click();
    await expect(pageB.getByRole("dialog", { name: /chat history/i })).toBeVisible();
    await expect(
      pageB.getByRole("dialog", { name: /chat history/i }).getByText("Browser A private question")
    ).toHaveCount(0);
  } else {
    await expect(
      pageB.getByRole("complementary").getByText("Browser A private question")
    ).toHaveCount(0);
  }

  const readStatus = await pageB.evaluate(async (id) => {
    const res = await fetch(`/api/conversations/${id}`);
    return res.status;
  }, convIdA);
  expect(readStatus).toBe(404);

  await ctxA.close();
  await ctxB.close();
});
