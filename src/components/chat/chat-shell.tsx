"use client";

import * as React from "react";
import Image from "next/image";
import { Menu, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChatComposer } from "@/components/chat/chat-composer";
import { HistorySidebar } from "@/components/chat/history-sidebar";
import { MessageList } from "@/components/chat/message-list";
import { SuggestedQuestions } from "@/components/chat/suggested-questions";
import { ThemeToggle } from "@/components/chat/theme-toggle";
import type {
  ChatMessage,
  ChatSource,
  Conversation,
  FeedbackValue,
} from "@/lib/chat-types";

function makeTempId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeTitle(prompt: string): string {
  const clean = prompt.trim().replace(/\s+/g, " ");
  return clean.length > 48 ? `${clean.slice(0, 48)}…` : clean;
}

function parseSourcesHeader(raw: string | null): ChatSource[] {
  if (!raw) return [];
  try {
    const decoded = decodeURIComponent(raw);
    const parsed = JSON.parse(decoded) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ChatSource =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as ChatSource).slug === "string" &&
        typeof (item as ChatSource).title === "string"
    );
  } catch {
    return [];
  }
}

function decodeHeader(raw: string | null): string | null {
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

interface FailedRequest {
  mode: "send" | "regenerate";
  conversationId: string | null;
  messages: ChatMessage[];
}

export function ChatShell() {
  const [conversations, setConversations] = React.useState<Conversation[]>([]);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [input, setInput] = React.useState("");
  const [isStreaming, setIsStreaming] = React.useState(false);
  const [isWaitingForFirstToken, setIsWaitingForFirstToken] = React.useState(false);
  const [errorBanner, setErrorBanner] = React.useState<string | null>(null);
  const [failedRequest, setFailedRequest] = React.useState<FailedRequest | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);

  const abortRef = React.useRef<AbortController | null>(null);
  const scrollEndRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    let active = true;
    fetch("/api/conversations", { credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { conversations?: Conversation[] };
        if (active && Array.isArray(data.conversations)) {
          setConversations(data.conversations);
        }
      })
      .catch(() => {
        // Keep empty list gracefully if DB is temporarily unreachable.
      });

    return () => {
      active = false;
      abortRef.current?.abort();
    };
  }, []);

  React.useEffect(() => {
    if (messages.length === 0) return;
    scrollEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, isWaitingForFirstToken, isStreaming]);

  function stopStreaming() {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setIsWaitingForFirstToken(false);
  }

  function startNewChat() {
    stopStreaming();
    setActiveId(null);
    setMessages([]);
    setInput("");
    setErrorBanner(null);
    setFailedRequest(null);
  }

  async function openConversation(id: string) {
    stopStreaming();
    setErrorBanner(null);
    setFailedRequest(null);

    try {
      const res = await fetch(`/api/conversations/${encodeURIComponent(id)}`, {
        credentials: "same-origin",
      });
      if (!res.ok) {
        setErrorBanner(
          res.status === 404
            ? "This conversation could not be found."
            : "Could not open this conversation right now."
        );
        return;
      }
      const data = (await res.json()) as {
        conversation?: Conversation & { messages?: ChatMessage[] };
      };
      if (data.conversation) {
        setActiveId(data.conversation.id);
        setMessages(data.conversation.messages ?? []);
      }
    } catch {
      setErrorBanner("Could not open this conversation right now.");
    }
  }

  async function deleteConversation(id: string) {
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/conversations/${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!res.ok) {
        setErrorBanner("Could not delete this conversation right now.");
        return;
      }
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeId === id) {
        startNewChat();
      }
    } catch {
      setErrorBanner("Could not delete this conversation right now.");
    }
  }

  async function clearAllHistory() {
    setErrorBanner(null);
    try {
      const res = await fetch("/api/conversations", {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!res.ok) {
        setErrorBanner("Could not clear chat history right now.");
        return;
      }
      stopStreaming();
      setConversations([]);
      setActiveId(null);
      setMessages([]);
      setInput("");
      setFailedRequest(null);
    } catch {
      setErrorBanner("Could not clear chat history right now.");
    }
  }

  function upsertSidebarConversation(id: string, title: string) {
    const now = new Date().toISOString();
    setConversations((prev) => {
      const existing = prev.find((c) => c.id === id);
      const updated: Conversation = {
        id,
        title: title || existing?.title || "New conversation",
        updatedAt: now,
      };
      return [updated, ...prev.filter((c) => c.id !== id)];
    });
  }

  async function streamReply(params: {
    mode: "send" | "regenerate";
    conversationId: string | null;
    historyForApi: ChatMessage[];
    isRetry?: boolean;
  }) {
    const tempAssistantId = makeTempId();
    const now = new Date().toISOString();
    let currentAssistantId = tempAssistantId;
    let resolvedConversationId = params.conversationId;

    setMessages((prev) => [
      ...prev,
      { id: tempAssistantId, role: "assistant", content: "", createdAt: now },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);
    setIsWaitingForFirstToken(true);
    setErrorBanner(null);
    setFailedRequest(null);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(resolvedConversationId ? { conversationId: resolvedConversationId } : {}),
          ...(params.mode === "regenerate" ? { regenerate: true } : {}),
          ...(params.isRetry ? { retry: true } : {}),
          messages: params.historyForApi.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        let errorMessage =
          response.status === 400
            ? "Please check your question and try again."
            : "Sorry, I couldn't reach the helpdesk server right now. Please try again.";
        try {
          const errJson = (await response.json()) as {
            error?: unknown;
            conversationId?: unknown;
            conversationTitle?: unknown;
            userMessageId?: unknown;
          };
          if (typeof errJson.error === "string" && errJson.error.trim()) {
            errorMessage = errJson.error.trim();
          }
          if (typeof errJson.conversationId === "string") {
            resolvedConversationId = errJson.conversationId;
            setActiveId(errJson.conversationId);
            const title =
              typeof errJson.conversationTitle === "string"
                ? errJson.conversationTitle
                : makeTitle(params.historyForApi.at(-1)?.content ?? "");
            upsertSidebarConversation(errJson.conversationId, title);
          }
          if (typeof errJson.userMessageId === "string") {
            const serverUserId = errJson.userMessageId;
            const lastUserIdx = params.historyForApi.findLastIndex(
              (m) => m.role === "user"
            );
            if (lastUserIdx >= 0) {
              const targetTmpId = params.historyForApi[lastUserIdx]?.id;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === targetTmpId ? { ...m, id: serverUserId } : m
                )
              );
            }
          }
        } catch {
          // Keep default error message when response body is not JSON.
        }
        setFailedRequest({
          mode: params.mode,
          conversationId: resolvedConversationId,
          messages: params.historyForApi,
        });
        throw new Error(errorMessage);
      }

      const headerConvId = response.headers.get("X-EKC-Conversation-Id");
      const headerConvTitle = decodeHeader(
        response.headers.get("X-EKC-Conversation-Title")
      );
      const headerUserMsgId = response.headers.get("X-EKC-User-Message-Id");
      const headerAssistantId = response.headers.get("X-EKC-Message-Id");
      const sources = parseSourcesHeader(response.headers.get("X-EKC-Sources"));

      if (headerConvId) {
        resolvedConversationId = headerConvId;
        setActiveId(headerConvId);
        upsertSidebarConversation(
          headerConvId,
          headerConvTitle ?? makeTitle(params.historyForApi.at(-1)?.content ?? "")
        );
      }

      if (headerAssistantId) {
        currentAssistantId = headerAssistantId;
      }

      setMessages((prev) =>
        prev.map((m) => {
          if (m.id === tempAssistantId) {
            return { ...m, id: currentAssistantId, sources };
          }
          if (
            headerUserMsgId &&
            m.id === params.historyForApi.at(-1)?.id &&
            m.role === "user"
          ) {
            return { ...m, id: headerUserMsgId };
          }
          return m;
        })
      );

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        if (!chunk) continue;

        if (accumulated.length === 0) {
          setIsWaitingForFirstToken(false);
        }
        accumulated += chunk;

        const targetId = currentAssistantId;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === targetId ? { ...m, content: accumulated } : m
          )
        );
      }

      const tail = decoder.decode();
      if (tail) {
        accumulated += tail;
        const targetId = currentAssistantId;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === targetId ? { ...m, content: accumulated } : m
          )
        );
      }
    } catch (err) {
      if (controller.signal.aborted) {
        const targetId = currentAssistantId;
        setMessages((prev) =>
          prev.filter((m) => m.id !== targetId || m.content.trim().length > 0)
        );
      } else {
        const message =
          err instanceof Error
            ? err.message
            : "Sorry, something went wrong. Please try again.";
        setErrorBanner(message);
        const targetId = currentAssistantId;
        setMessages((prev) => prev.filter((m) => m.id !== targetId));
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsStreaming(false);
      setIsWaitingForFirstToken(false);
    }
  }

  async function handleSend(rawText: string) {
    const content = rawText.trim();
    if (!content || isStreaming) return;

    const now = new Date().toISOString();
    const userMessage: ChatMessage = {
      id: makeTempId(),
      role: "user",
      content,
      createdAt: now,
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    setInput("");

    await streamReply({
      mode: "send",
      conversationId: activeId,
      historyForApi: nextHistory,
    });
  }

  async function handleRegenerate() {
    if (isStreaming) return;
    const lastUserIndex = messages.findLastIndex((m) => m.role === "user");
    if (lastUserIndex === -1) return;

    const truncated = messages.slice(0, lastUserIndex + 1);
    setMessages(truncated);

    await streamReply({
      mode: "regenerate",
      conversationId: activeId,
      historyForApi: truncated,
    });
  }

  async function handleRetry() {
    if (!failedRequest || isStreaming) return;
    await streamReply({
      mode: failedRequest.mode,
      conversationId: failedRequest.conversationId,
      historyForApi: failedRequest.messages,
      isRetry: true,
    });
  }

  async function handleFeedback(messageId: string, value: FeedbackValue) {
    const target = messages.find((m) => m.id === messageId);
    if (!target) return;

    const previous = target.feedback;
    const nextFeedback: FeedbackValue | undefined =
      previous === value ? undefined : value;

    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, feedback: nextFeedback } : m
      )
    );

    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId,
          helpful:
            nextFeedback === undefined ? null : nextFeedback === "up",
        }),
      });
      if (!res.ok) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId ? { ...m, feedback: previous } : m
          )
        );
      }
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, feedback: previous } : m
        )
      );
    }
  }

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      <a
        href="#chat-main"
        className="visually-hidden fixed left-3 top-3 z-50 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground shadow"
      >
        Skip to chat
      </a>

      <HistorySidebar
        conversations={conversations}
        activeId={activeId}
        onSelect={(id) => void openConversation(id)}
        onNewChat={startNewChat}
        onDeleteConversation={(id) => void deleteConversation(id)}
        onClearHistory={() => void clearAllHistory()}
        mobileOpen={mobileDrawerOpen}
        onCloseMobile={() => setMobileDrawerOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open chat history"
              aria-controls="mobile-history-drawer"
              aria-expanded={mobileDrawerOpen}
              className="md:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </Button>

            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white p-0.5 ring-1 ring-border">
                <Image
                  src="/ekc-logo.png"
                  alt="EKC Logo"
                  width={28}
                  height={28}
                  className="h-full w-full object-contain"
                />
              </span>
              <div className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-bold text-foreground">
                  EKC AI Helpdesk
                </span>
                <span className="hidden truncate text-[11px] text-muted-foreground sm:block">
                  Eranad Knowledge City Technical Campus
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {messages.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={startNewChat}
                aria-label="Clear chat"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Clear chat</span>
              </Button>
            )}
            <ThemeToggle />
          </div>
        </header>

        <main
          id="chat-main"
          tabIndex={-1}
          className="chat-scroll flex-1 overflow-y-auto px-3 sm:px-4"
        >
          {messages.length === 0 ? (
            <SuggestedQuestions onSelect={handleSend} disabled={isStreaming} />
          ) : (
            <MessageList
              messages={messages}
              isStreaming={isStreaming}
              isWaitingForFirstToken={isWaitingForFirstToken}
              onRegenerate={() => void handleRegenerate()}
              onFeedback={(id, val) => void handleFeedback(id, val)}
            />
          )}

          {errorBanner && (
            <div
              role="alert"
              className="mx-auto mb-4 flex max-w-3xl flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
            >
              <span>{errorBanner}</span>
              {failedRequest && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleRetry()}
                  disabled={isStreaming}
                >
                  Retry
                </Button>
              )}
            </div>
          )}

          <div ref={scrollEndRef} />
        </main>

        <ChatComposer
          value={input}
          onChange={setInput}
          onSubmit={handleSend}
          onStop={stopStreaming}
          isStreaming={isStreaming}
        />
      </div>
    </div>
  );
}
