import crypto from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { ChatMessage, ChatSource, FeedbackValue } from "@/lib/chat-types";
import {
  makeConversationTitle,
  SupabaseChatHistoryStore,
  type ChatHistoryStore,
  type ConversationDetail,
  type ConversationSummary,
} from "@/lib/db/chat-store";
import type { SupabaseClient } from "@supabase/supabase-js";
import { handleChatRequest, type ChatPipelineDeps } from "@/lib/rag/chat-pipeline";
import type { RetrievedChunk } from "@/lib/rag/retrieve";
import { createRateLimiter } from "@/lib/rate-limit";

class InMemoryChatStore implements ChatHistoryStore {
  conversations = new Map<string, { sessionHash: string; summary: ConversationSummary; messages: ChatMessage[] }>();
  logs: Array<{ query: string; isRefusal: boolean; helpful?: boolean | null }> = [];

  async listConversations(sessionHash: string): Promise<ConversationSummary[]> {
    return [...this.conversations.values()]
      .filter((c) => c.sessionHash === sessionHash)
      .map((c) => c.summary);
  }

  async getConversation(sessionHash: string, conversationId: string): Promise<ConversationDetail | null> {
    const rec = this.conversations.get(conversationId);
    if (!rec || rec.sessionHash !== sessionHash) return null;
    return { ...rec.summary, messages: [...rec.messages] };
  }

  async createConversation(sessionHash: string, firstUserMessage: string): Promise<ConversationSummary> {
    const now = new Date().toISOString();
    const summary: ConversationSummary = {
      id: crypto.randomUUID(),
      title: makeConversationTitle(firstUserMessage),
      createdAt: now,
      updatedAt: now,
    };
    this.conversations.set(summary.id, { sessionHash, summary, messages: [] });
    return summary;
  }

  async deleteConversation(sessionHash: string, conversationId: string): Promise<boolean> {
    const rec = this.conversations.get(conversationId);
    if (!rec || rec.sessionHash !== sessionHash) return false;
    return this.conversations.delete(conversationId);
  }

  async clearConversations(sessionHash: string): Promise<number> {
    let count = 0;
    for (const [id, rec] of this.conversations.entries()) {
      if (rec.sessionHash === sessionHash) {
        this.conversations.delete(id);
        count += 1;
      }
    }
    return count;
  }

  async appendMessage(
    sessionHash: string,
    conversationId: string,
    message: {
      id?: string;
      role: "user" | "assistant";
      content: string;
      sources?: ChatSource[];
    }
  ): Promise<ChatMessage | null> {
    const rec = this.conversations.get(conversationId);
    if (!rec || rec.sessionHash !== sessionHash) return null;
    const saved: ChatMessage = {
      id: message.id ?? crypto.randomUUID(),
      role: message.role,
      content: message.content,
      createdAt: new Date().toISOString(),
      sources: message.sources ?? [],
    };
    rec.messages.push(saved);
    return saved;
  }

  async deleteLatestAssistantIfTrailing(sessionHash: string, conversationId: string): Promise<boolean> {
    const rec = this.conversations.get(conversationId);
    if (!rec || rec.sessionHash !== sessionHash) return false;
    const last = rec.messages.at(-1);
    if (!last || last.role !== "assistant") return false;
    rec.messages.pop();
    return true;
  }

  async setMessageFeedback(
    sessionHash: string,
    messageId: string,
    feedback: FeedbackValue | null
  ): Promise<boolean> {
    for (const rec of this.conversations.values()) {
      if (rec.sessionHash !== sessionHash) continue;
      const msg = rec.messages.find((m) => m.id === messageId && m.role === "assistant");
      if (msg) {
        msg.feedback = feedback ?? undefined;
        return true;
      }
    }
    return false;
  }

  async logQuery(entry: { query: string; isRefusal: boolean }): Promise<void> {
    this.logs.push({ query: entry.query, isRefusal: entry.isRefusal });
  }
}

const sampleChunk: RetrievedChunk = {
  chunkId: "c1",
  documentId: "d1",
  documentSlug: "about-ekctc",
  documentTitle: "About EKCTC",
  sourceFile: "report.pdf",
  sourceDate: "2026-12-26",
  heading: "About",
  content: "Cherukulam, Manjeri.",
  metadata: {},
  vectorScore: 0.85,
  ftsScore: 0.4,
  rrfScore: 0.04,
};

function makeDeps(store: InMemoryChatStore, sessionHash: string, overrides: Partial<ChatPipelineDeps> = {}): ChatPipelineDeps {
  return {
    rateLimiter: createRateLimiter(15, 60_000),
    minVectorSimilarity: 0.62,
    timeoutMs: 5_000,
    retryDelayMs: 0,
    sessionHash,
    chatStore: store,
    retrieve: vi.fn(async () => [sampleChunk]),
    getOfficeContact: vi.fn(async () => "Email: office@ekc.edu.in"),
    rewriteQuery: vi.fn(async (_h, q) => q),
    streamAnswer: vi.fn(async () => ({
      textStream: (async function* () {
        yield "EKCTC is in Manjeri.";
      })(),
    })),
    ...overrides,
  };
}

describe("Phase 5 persistence, ownership, regenerate, and transient retry", () => {
  it("saves conversations per session, enforces ownership, and regenerates without duplicating the user message", async () => {
    const store = new InMemoryChatStore();
    const depsA = makeDeps(store, "hash-browser-a");
    const depsB = makeDeps(store, "hash-browser-b");

    // Browser A sends first message -> auto-titled conversation created.
    const res1 = await handleChatRequest(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: "Where is EKCTC located?" }],
        }),
      }),
      depsA
    );
    expect(res1.status).toBe(200);
    await res1.text();

    const convId = res1.headers.get("X-EKC-Conversation-Id")!;
    const assistantMsgId = res1.headers.get("X-EKC-Message-Id")!;
    expect(convId).toBeTruthy();
    expect(decodeURIComponent(res1.headers.get("X-EKC-Conversation-Title") ?? "")).toBe(
      "Where is EKCTC located?"
    );

    // Browser B CANNOT open, write, delete, or submit feedback on Browser A's conversation.
    expect(await store.getConversation("hash-browser-b", convId)).toBeNull();
    expect(await store.deleteConversation("hash-browser-b", convId)).toBe(false);
    expect(await store.setMessageFeedback("hash-browser-b", assistantMsgId, "up")).toBe(false);

    const hijackRes = await handleChatRequest(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: convId,
          messages: [{ role: "user", content: "Try hijacking" }],
        }),
      }),
      depsB
    );
    expect(hijackRes.status).toBe(404);

    // Browser A regenerates -> replaces latest assistant reply without duplicating user message.
    const regenDeps = makeDeps(store, "hash-browser-a", {
      streamAnswer: vi.fn(async () => ({
        textStream: (async function* () {
          yield "Regenerated: Cherukulam, Manjeri.";
        })(),
      })),
    });
    const res2 = await handleChatRequest(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: convId,
          regenerate: true,
          messages: [{ role: "user", content: "Where is EKCTC located?" }],
        }),
      }),
      regenDeps
    );
    expect(res2.status).toBe(200);
    expect(await res2.text()).toBe("Regenerated: Cherukulam, Manjeri.");

    const detail = await store.getConversation("hash-browser-a", convId);
    expect(detail?.messages).toHaveLength(2);
    expect(detail?.messages.filter((m) => m.role === "user")).toHaveLength(1);
    expect(detail?.messages[1]?.content).toBe("Regenerated: Cherukulam, Manjeri.");
  });

  it("retries once on transient 503/429 before succeeding, and preserves user message ID on final failure", async () => {
    const store = new InMemoryChatStore();
    const flakyStream = vi
      .fn()
      .mockRejectedValueOnce(new Error("503 service unavailable"))
      .mockResolvedValueOnce({
        textStream: (async function* () {
          yield "Recovered reply.";
        })(),
      });

    const deps = makeDeps(store, "hash-a", { streamAnswer: flakyStream });
    const res = await handleChatRequest(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: "Where is EKCTC?" }] }),
      }),
      deps
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("Recovered reply.");
    expect(flakyStream).toHaveBeenCalledTimes(2);

    // Exhausted 429 returns friendly JSON + conversationId/userMessageId; retry does not duplicate user row.
    const always429 = vi.fn().mockRejectedValue(new Error("429 RESOURCE_EXHAUSTED"));
    const failDeps = makeDeps(store, "hash-a", { streamAnswer: always429 });
    const failRes = await handleChatRequest(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: "Tell me more" }] }),
      }),
      failDeps
    );
    expect(failRes.status).toBe(429);
    expect(always429).toHaveBeenCalledTimes(2);
    const errJson = (await failRes.json()) as {
      error: string;
      conversationId: string;
      userMessageId: string;
    };
    expect(errJson.error).toMatch(/too many requests/i);
    expect(errJson.conversationId).toBeTruthy();

    // Retry reuses existing user message without duplicating it.
    const recoverDeps = makeDeps(store, "hash-a");
    const retryRes = await handleChatRequest(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: errJson.conversationId,
          retry: true,
          messages: [{ role: "user", content: "Tell me more" }],
        }),
      }),
      recoverDeps
    );
    expect(retryRes.status).toBe(200);
    await retryRes.text();
    const afterRetry = await store.getConversation("hash-a", errJson.conversationId);
    expect(afterRetry?.messages.filter((m) => m.role === "user")).toHaveLength(1);
  });

  it("SupabaseChatHistoryStore deletes matching query_logs on deleteConversation and clearConversations", async () => {
    const ops: Array<{ table: string; op: string; args: unknown[] }> = [];
    const mockClient = {
      from: (table: string) => ({
        select: () => ({
          eq: (...eqArgs: unknown[]) => ({
            maybeSingle: async () => {
              ops.push({ table, op: "select_one", args: eqArgs });
              return { data: eqArgs[1] === "conv-1" ? { id: "conv-1" } : null, error: null };
            },
            eq: (...eq2Args: unknown[]) => ({
              maybeSingle: async () => {
                ops.push({ table, op: "verify_owner", args: [eqArgs, eq2Args] });
                return { data: eqArgs[1] === "conv-1" ? { id: "conv-1" } : null, error: null };
              },
            }),
            then: (resolve: (val: unknown) => void) => {
              ops.push({ table, op: "select_list", args: eqArgs });
              resolve({ data: [{ id: "conv-1" }, { id: "conv-2" }], error: null });
            },
          }),
        }),
        delete: () => ({
          eq: (...eqArgs: unknown[]) => ({
            eq: (...eq2Args: unknown[]) => ({
              select: async () => {
                ops.push({ table, op: "delete_eq_eq", args: [eqArgs, eq2Args] });
                return { data: [{ id: eqArgs[1] }], error: null };
              },
            }),
            select: async () => {
              ops.push({ table, op: "delete_eq_select", args: eqArgs });
              return { data: [{ id: "conv-1" }, { id: "conv-2" }], error: null };
            },
            then: (resolve: (val: unknown) => void) => {
              ops.push({ table, op: "delete_eq", args: eqArgs });
              resolve({ error: null });
            },
          }),
          in: (...inArgs: unknown[]) => {
            ops.push({ table, op: "delete_in", args: inArgs });
            return Promise.resolve({ error: null });
          },
        }),
      }),
    };

    const store = new SupabaseChatHistoryStore(mockClient as unknown as SupabaseClient);

    // Unowned conversation delete returns false and never touches query_logs.
    expect(await store.deleteConversation("session-b", "conv-other")).toBe(false);
    expect(ops.filter((o) => o.table === "query_logs")).toHaveLength(0);

    // Owned conversation delete removes query_logs first, then conversation.
    expect(await store.deleteConversation("session-a", "conv-1")).toBe(true);
    const logDelIndex = ops.findIndex((o) => o.table === "query_logs" && o.op === "delete_eq");
    const convDelIndex = ops.findIndex((o) => o.table === "conversations" && o.op === "delete_eq_eq");
    expect(logDelIndex).toBeGreaterThanOrEqual(0);
    expect(convDelIndex).toBeGreaterThan(logDelIndex);

    // Clear history removes query_logs for all owned conversations, then deletes conversations.
    ops.length = 0;
    expect(await store.clearConversations("session-a")).toBe(2);
    expect(ops).toContainEqual({
      table: "query_logs",
      op: "delete_in",
      args: ["conversation_id", ["conv-1", "conv-2"]],
    });
    expect(ops.some((o) => o.table === "conversations" && o.op === "delete_eq_select")).toBe(true);
  });
});
