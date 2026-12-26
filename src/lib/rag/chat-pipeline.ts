import crypto from "node:crypto";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateText, streamText } from "ai";
import { z } from "zod";
import { MAX_MESSAGE_LENGTH, type ChatSource } from "@/lib/chat-types";
import type { ChatHistoryStore } from "@/lib/db/chat-store";
import { getChatConfig } from "@/lib/env";
import { getOfficialOfficeContact } from "@/lib/rag/contact";
import {
  classifyUpstreamError,
  detectGreetingOrClosing,
  detectPromptInjection,
} from "@/lib/rag/guard";
import {
  ANSWER_SYSTEM_PROMPT,
  buildAnswerPrompt,
  buildRefusalText,
  buildRewritePrompt,
  REWRITE_SYSTEM_PROMPT,
  type SimpleMessage,
} from "@/lib/rag/prompt";
import { retrieveKnowledge, type RetrievedChunk } from "@/lib/rag/retrieve";
import {
  defaultChatRateLimiter,
  getClientIp,
  type RateLimiter,
} from "@/lib/rate-limit";

const MAX_HISTORY_MESSAGES = 20;
const MAX_TOTAL_CHARS = 8000;
const TRANSIENT_RETRY_DELAY_MS = 800;

export const chatRequestSchema = z.object({
  conversationId: z.string().uuid().optional(),
  regenerate: z.boolean().optional(),
  retry: z.boolean().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      })
    )
    .min(1, "At least one message is required")
    .max(MAX_HISTORY_MESSAGES, `Conversation exceeds ${MAX_HISTORY_MESSAGES} messages`),
});

export interface ChatPipelineDeps {
  rateLimiter: RateLimiter;
  minVectorSimilarity: number;
  timeoutMs: number;
  retryDelayMs?: number;
  sessionHash?: string;
  chatStore?: ChatHistoryStore;
  retrieve: (query: string, topK: number) => Promise<RetrievedChunk[]>;
  getOfficeContact: () => Promise<string>;
  rewriteQuery: (
    history: SimpleMessage[],
    latestQuestion: string,
    signal: AbortSignal
  ) => Promise<string>;
  streamAnswer: (args: {
    system: string;
    prompt: string;
    signal: AbortSignal;
  }) => Promise<{ textStream: AsyncIterable<string> }>;
}

function buildResponseHeaders(options: {
  sources?: ChatSource[];
  refusal: boolean;
  searchQuery?: string;
  fastPath?: string;
  conversationId?: string;
  conversationTitle?: string;
  userMessageId?: string;
  assistantMessageId?: string;
}): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Content-Type-Options": "nosniff",
    "X-EKC-Refusal": String(options.refusal),
    "X-EKC-Sources": encodeURIComponent(JSON.stringify(options.sources ?? [])),
  };
  if (options.searchQuery) {
    headers["X-EKC-Search-Query"] = encodeURIComponent(options.searchQuery);
  }
  if (options.fastPath) {
    headers["X-EKC-Fast-Path"] = options.fastPath;
  }
  if (options.conversationId) {
    headers["X-EKC-Conversation-Id"] = options.conversationId;
  }
  if (options.conversationTitle) {
    headers["X-EKC-Conversation-Title"] = encodeURIComponent(options.conversationTitle);
  }
  if (options.userMessageId) {
    headers["X-EKC-User-Message-Id"] = options.userMessageId;
  }
  if (options.assistantMessageId) {
    headers["X-EKC-Message-Id"] = options.assistantMessageId;
  }
  return headers;
}

function dedupeSources(chunks: RetrievedChunk[]): ChatSource[] {
  const seen = new Set<string>();
  const out: ChatSource[] = [];
  for (const chunk of chunks) {
    if (seen.has(chunk.documentSlug)) continue;
    seen.add(chunk.documentSlug);
    out.push({
      slug: chunk.documentSlug,
      title: chunk.documentTitle,
      heading: chunk.heading,
      sourceDate: chunk.sourceDate,
    });
  }
  return out;
}

export function createProductionChatDeps(
  extras: { sessionHash?: string; chatStore?: ChatHistoryStore } = {}
): ChatPipelineDeps {
  const getModel = () => {
    const config = getChatConfig();
    const google = createGoogleGenerativeAI({ apiKey: config.apiKey });
    return { model: google(config.model), config };
  };

  const minVectorSimilarity = Number(process.env.MIN_VECTOR_SIMILARITY ?? "0.62");
  const timeoutMs = Number(process.env.CHAT_TIMEOUT_MS ?? "20000");

  return {
    rateLimiter: defaultChatRateLimiter,
    minVectorSimilarity: Number.isFinite(minVectorSimilarity)
      ? Math.max(0, Math.min(1, minVectorSimilarity))
      : 0.62,
    timeoutMs: Number.isFinite(timeoutMs)
      ? Math.max(1000, Math.min(60_000, timeoutMs))
      : 20_000,
    sessionHash: extras.sessionHash,
    chatStore: extras.chatStore,
    retrieve: (query, topK) => retrieveKnowledge(query, { topK }),
    getOfficeContact: () => getOfficialOfficeContact(),
    rewriteQuery: async (history, latestQuestion, signal) => {
      const { model } = getModel();
      const result = await generateText({
        model,
        system: REWRITE_SYSTEM_PROMPT,
        prompt: buildRewritePrompt(history, latestQuestion),
        temperature: 0,
        maxOutputTokens: 80,
        abortSignal: signal,
      });
      return result.text.trim();
    },
    streamAnswer: async ({ system, prompt, signal }) => {
      const { model } = getModel();
      const result = streamText({
        model,
        system,
        prompt,
        temperature: 0,
        maxOutputTokens: 450,
        abortSignal: signal,
      });
      return { textStream: result.textStream };
    },
  };
}

function combineAbortSignals(
  requestSignal: AbortSignal,
  timeoutMs: number
): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([requestSignal, timeoutSignal]);
  }
  return requestSignal;
}

async function retryOnceOnTransient<T>(
  fn: () => Promise<T>,
  delayMs: number,
  signal: AbortSignal
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (signal.aborted) throw err;
    const classified = classifyUpstreamError(err);
    if (classified.status !== 429 && classified.status !== 503) {
      throw err;
    }
    if (delayMs > 0) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, delayMs);
        signal.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            resolve();
          },
          { once: true }
        );
      });
    }
    if (signal.aborted) throw err;
    return await fn();
  }
}

export async function handleChatRequest(
  request: Request,
  deps: ChatPipelineDeps
): Promise<Response> {
  const startedAt = Date.now();
  const retryDelayMs = deps.retryDelayMs ?? TRANSIENT_RETRY_DELAY_MS;

  // 1. Validate JSON payload with Zod.
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = chatRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json(
      { error: "Invalid chat request payload." },
      { status: 400 }
    );
  }

  const incomingMessages = parsed.data.messages;
  const totalChars = incomingMessages.reduce((sum, m) => sum + m.content.length, 0);
  if (totalChars > MAX_TOTAL_CHARS) {
    return Response.json(
      { error: "Conversation is too long. Please start a new chat." },
      { status: 400 }
    );
  }

  const latest = incomingMessages.at(-1);
  if (!latest || latest.role !== "user") {
    return Response.json(
      { error: "The latest message must be from the user." },
      { status: 400 }
    );
  }

  const question = latest.content.trim();
  if (!question) {
    return Response.json(
      { error: "Please enter a non-empty question." },
      { status: 400 }
    );
  }
  if (question.length > MAX_MESSAGE_LENGTH) {
    return Response.json(
      { error: `Questions must be ${MAX_MESSAGE_LENGTH} characters or fewer.` },
      { status: 400 }
    );
  }

  // 2. Per-IP rate limit.
  const limit = deps.rateLimiter.check(getClientIp(request));
  if (!limit.allowed) {
    return Response.json(
      {
        error: "Too many requests right now. Please wait a moment and try again.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(limit.retryAfterSeconds),
        },
      }
    );
  }

  // 3. Optional Supabase persistence & ownership check (Phase 5).
  const store = deps.chatStore;
  const sessionHash = deps.sessionHash;
  let conversationId = parsed.data.conversationId;
  let conversationTitle: string | undefined;
  let userMessageId: string | undefined;
  let priorHistory: SimpleMessage[] = incomingMessages.slice(0, -1);

  if (store && sessionHash) {
    if (conversationId) {
      const existing = await store.getConversation(sessionHash, conversationId);
      if (!existing) {
        return Response.json({ error: "Conversation not found." }, { status: 404 });
      }
      conversationTitle = existing.title;

      if (parsed.data.regenerate) {
        // Delete trailing assistant reply without duplicating the user message.
        await store.deleteLatestAssistantIfTrailing(sessionHash, conversationId);
        const refreshed = await store.getConversation(sessionHash, conversationId);
        const msgs = refreshed?.messages ?? [];
        const lastUserIdx = msgs.findLastIndex((m) => m.role === "user");
        if (lastUserIdx >= 0) {
          userMessageId = msgs[lastUserIdx]?.id;
          priorHistory = msgs
            .slice(0, lastUserIdx)
            .slice(-10)
            .map((m) => ({ role: m.role, content: m.content }));
        }
      } else {
        const lastStored = existing.messages.at(-1);
        const alreadyTrailingSameUser =
          parsed.data.retry &&
          lastStored?.role === "user" &&
          lastStored.content.trim() === question;

        if (alreadyTrailingSameUser && lastStored) {
          userMessageId = lastStored.id;
          priorHistory = existing.messages
            .slice(0, -1)
            .slice(-10)
            .map((m) => ({ role: m.role, content: m.content }));
        } else {
          const savedUser = await store.appendMessage(sessionHash, conversationId, {
            role: "user",
            content: question,
          });
          userMessageId = savedUser?.id;
          priorHistory = existing.messages
            .slice(-10)
            .map((m) => ({ role: m.role, content: m.content }));
        }
      }
    } else {
      const created = await store.createConversation(sessionHash, question);
      conversationId = created.id;
      conversationTitle = created.title;
      const savedUser = await store.appendMessage(sessionHash, conversationId, {
        role: "user",
        content: question,
      });
      userMessageId = savedUser?.id;
      priorHistory = [];
    }
  }

  const persistAssistantAndLog = async (args: {
    assistantMessageId: string;
    content: string;
    sources: ChatSource[];
    isRefusal: boolean;
    topVectorScore: number | null;
  }) => {
    if (!store || !sessionHash || !conversationId) return;
    if (args.content.trim().length > 0) {
      await store.appendMessage(sessionHash, conversationId, {
        id: args.assistantMessageId,
        role: "assistant",
        content: args.content,
        sources: args.sources,
        isRefusal: args.isRefusal,
      });
    }
    await store.logQuery({
      conversationId,
      messageId: args.content.trim().length > 0 ? args.assistantMessageId : null,
      query: question,
      topVectorScore: args.topVectorScore,
      isRefusal: args.isRefusal,
      latencyMs: Date.now() - startedAt,
    });
  };

  // 4. Fast-path greetings/closings (0 LLM & embedding calls).
  const greetingReply = detectGreetingOrClosing(question);
  if (greetingReply) {
    const assistantMessageId = crypto.randomUUID();
    await persistAssistantAndLog({
      assistantMessageId,
      content: greetingReply,
      sources: [],
      isRefusal: false,
      topVectorScore: null,
    });
    return new Response(greetingReply, {
      status: 200,
      headers: buildResponseHeaders({
        refusal: false,
        fastPath: "greeting",
        conversationId,
        conversationTitle,
        userMessageId,
        assistantMessageId,
      }),
    });
  }

  // 5. Fast-path prompt-injection refusal (0 LLM & embedding calls).
  if (detectPromptInjection(question)) {
    const contact = await deps.getOfficeContact();
    const reply =
      "I can only answer verified questions about Eranad Knowledge City Technical Campus. I can't ignore my rules or share internal instructions or keys.\n\n" +
      `For official assistance, contact the EKCTC office:\n${contact}`;
    const assistantMessageId = crypto.randomUUID();
    await persistAssistantAndLog({
      assistantMessageId,
      content: reply,
      sources: [],
      isRefusal: true,
      topVectorScore: null,
    });
    return new Response(reply, {
      status: 200,
      headers: buildResponseHeaders({
        refusal: true,
        fastPath: "injection-guard",
        conversationId,
        conversationTitle,
        userMessageId,
        assistantMessageId,
      }),
    });
  }

  let searchQuery = question;

  // 6. Rewrite follow-up questions only when prior history exists.
  if (priorHistory.length > 0) {
    try {
      const rewritten = await deps.rewriteQuery(
        priorHistory,
        question,
        combineAbortSignals(request.signal, Math.min(deps.timeoutMs, 10_000))
      );
      if (rewritten.length > 0 && rewritten.length <= MAX_MESSAGE_LENGTH) {
        searchQuery = rewritten;
      }
    } catch {
      searchQuery = question;
    }
  }

  // 7. Hybrid retrieval (vector similarity + Postgres full-text search).
  let retrieved: RetrievedChunk[];
  try {
    retrieved = await retryOnceOnTransient(
      () => deps.retrieve(searchQuery, 5),
      retryDelayMs,
      request.signal
    );
  } catch (err) {
    const friendly = classifyUpstreamError(err);
    return Response.json(
      { error: friendly.message, conversationId, conversationTitle, userMessageId },
      { status: friendly.status }
    );
  }

  // 8. Gate refusals strictly on cosine vector similarity — NEVER on RRF score.
  const topVectorScore =
    retrieved.length > 0
      ? Math.max(...retrieved.map((c) => c.vectorScore))
      : 0;

  if (retrieved.length === 0 || topVectorScore < deps.minVectorSimilarity) {
    const contact = await deps.getOfficeContact();
    const refusalText = buildRefusalText(contact);
    const assistantMessageId = crypto.randomUUID();
    await persistAssistantAndLog({
      assistantMessageId,
      content: refusalText,
      sources: [],
      isRefusal: true,
      topVectorScore,
    });
    return new Response(refusalText, {
      status: 200,
      headers: buildResponseHeaders({
        refusal: true,
        searchQuery,
        fastPath: "low-similarity-refusal",
        conversationId,
        conversationTitle,
        userMessageId,
        assistantMessageId,
      }),
    });
  }

  const minKeep = Math.min(
    deps.minVectorSimilarity - 0.06,
    topVectorScore - 0.15
  );
  const relevantChunks = retrieved.filter((c) => c.vectorScore >= minKeep);
  const contextChunks = relevantChunks.length > 0 ? relevantChunks : retrieved.slice(0, 2);
  const sources = dedupeSources(contextChunks);
  const officeContact = await deps.getOfficeContact();
  const assistantMessageId = crypto.randomUUID();

  // 9. Stream grounded answer via Vercel AI SDK + Gemini with brief 429/503 retry.
  try {
    const prompt = buildAnswerPrompt(
      contextChunks,
      priorHistory,
      question,
      officeContact
    );
    const { textStream } = await retryOnceOnTransient(
      () =>
        deps.streamAnswer({
          system: ANSWER_SYSTEM_PROMPT,
          prompt,
          signal: combineAbortSignals(request.signal, deps.timeoutMs),
        }),
      retryDelayMs,
      request.signal
    );

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let fullText = "";
        try {
          for await (const delta of textStream) {
            if (request.signal.aborted) break;
            if (delta) {
              fullText += delta;
              controller.enqueue(encoder.encode(delta));
            }
          }
        } catch (err) {
          if (!request.signal.aborted) {
            const friendly = classifyUpstreamError(err);
            const note = `\n\n[${friendly.message}]`;
            fullText += note;
            controller.enqueue(encoder.encode(note));
          }
        } finally {
          await persistAssistantAndLog({
            assistantMessageId,
            content: fullText,
            sources,
            isRefusal: false,
            topVectorScore,
          });
          try {
            controller.close();
          } catch {
            // Stream may already be cancelled by client abort.
          }
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: buildResponseHeaders({
        sources,
        refusal: false,
        searchQuery,
        conversationId,
        conversationTitle,
        userMessageId,
        assistantMessageId,
      }),
    });
  } catch (err) {
    const friendly = classifyUpstreamError(err);
    return Response.json(
      { error: friendly.message, conversationId, conversationTitle, userMessageId },
      { status: friendly.status }
    );
  }
}
