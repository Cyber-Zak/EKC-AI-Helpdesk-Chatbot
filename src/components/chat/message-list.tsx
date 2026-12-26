"use client";

import Image from "next/image";
import { RefreshCw, ThumbsDown, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/chat/copy-button";
import { TypingIndicator } from "@/components/chat/typing-indicator";
import type { ChatMessage, FeedbackValue } from "@/lib/chat-types";

export interface MessageListProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  isWaitingForFirstToken: boolean;
  onRegenerate: () => void;
  onFeedback: (messageId: string, value: FeedbackValue) => void;
}

export function MessageList({
  messages,
  isStreaming,
  isWaitingForFirstToken,
  onRegenerate,
  onFeedback,
}: MessageListProps) {
  const lastAssistantId = [...messages]
    .reverse()
    .find((m) => m.role === "assistant")?.id;

  return (
    <ol
      aria-label="Conversation messages"
      className="mx-auto flex w-full max-w-3xl flex-col gap-4 py-4"
    >
      {messages.map((message) => {
        const isUser = message.role === "user";
        const isLatestAssistant = !isUser && message.id === lastAssistantId;
        const showEmptyTyping =
          !isUser && !message.content && isWaitingForFirstToken;

        return (
          <li
            key={message.id}
            className={`flex gap-2.5 ${isUser ? "justify-end" : "justify-start"}`}
          >
            {!isUser && (
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white shadow-xs ring-1 ring-border">
                <Image
                  src="/ekc-logo.png"
                  alt=""
                  width={26}
                  height={26}
                  aria-hidden="true"
                  className="h-6 w-6 object-contain"
                />
              </div>
            )}

            <div
              className={`flex max-w-[88%] flex-col gap-1.5 sm:max-w-[78%] ${
                isUser ? "items-end" : "items-start"
              }`}
            >
              {showEmptyTyping ? (
                <TypingIndicator />
              ) : (
                <div
                  className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-xs ${
                    isUser
                      ? "rounded-tr-sm bg-user-bubble text-user-bubble-foreground"
                      : "rounded-tl-sm border border-border bg-bot-bubble text-bot-bubble-foreground"
                  }`}
                >
                  {message.content}
                </div>
              )}

              {!isUser && message.content && !(isStreaming && isLatestAssistant) && (
                <>
                  {message.sources && message.sources.length > 0 && (
                    <div
                      aria-label="Sources"
                      className="flex flex-wrap items-center gap-1.5 pt-0.5"
                    >
                      <span className="text-[11px] font-medium text-muted-foreground">
                        Sources:
                      </span>
                      {message.sources.map((src) => (
                        <span
                          key={src.slug}
                          className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"
                        >
                          {src.title}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-0.5">
                  <CopyButton text={message.content} />

                  {isLatestAssistant && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={onRegenerate}
                      disabled={isStreaming}
                      aria-label="Regenerate response"
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  )}

                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onFeedback(message.id, "up")}
                    aria-label="Mark response helpful"
                    aria-pressed={message.feedback === "up"}
                    className={
                      message.feedback === "up"
                        ? "text-ekc-green"
                        : "text-muted-foreground hover:text-foreground"
                    }
                  >
                    <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>

                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onFeedback(message.id, "down")}
                    aria-label="Mark response not helpful"
                    aria-pressed={message.feedback === "down"}
                    className={
                      message.feedback === "down"
                        ? "text-destructive"
                        : "text-muted-foreground hover:text-foreground"
                    }
                  >
                    <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  </div>
                </>
              )}
            </div>
          </li>
        );
      })}

      {isWaitingForFirstToken &&
        messages.at(-1)?.role === "user" && (
          <li className="flex justify-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white shadow-xs ring-1 ring-border">
              <Image
                src="/ekc-logo.png"
                alt=""
                width={26}
                height={26}
                aria-hidden="true"
                className="h-6 w-6 object-contain"
              />
            </div>
            <TypingIndicator />
          </li>
        )}
    </ol>
  );
}
