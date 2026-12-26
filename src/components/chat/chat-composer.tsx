"use client";

import * as React from "react";
import { Mic, MicOff, SendHorizontal, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MAX_MESSAGE_LENGTH } from "@/lib/chat-types";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (text: string) => void;
  onStop: () => void;
  isStreaming: boolean;
}

const MAX_TEXTAREA_HEIGHT_PX = 104; // ~4 lines with text-sm leading-snug + py-2.5

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  isStreaming,
}: ChatComposerProps) {
  const [error, setError] = React.useState<string | null>(null);
  const [isListening, setIsListening] = React.useState(false);
  const [voiceNotice, setVoiceNotice] = React.useState<string | null>(null);
  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  const trimmed = value.trim();
  const isTooLong = value.length > MAX_MESSAGE_LENGTH;
  const canSend = trimmed.length > 0 && !isTooLong && !isStreaming;

  React.useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT_PX);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > MAX_TEXTAREA_HEIGHT_PX ? "auto" : "hidden";
  }, [value]);

  React.useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  function handleChange(next: string) {
    onChange(next);
    if (next.length > MAX_MESSAGE_LENGTH) {
      setError(`Please keep your question under ${MAX_MESSAGE_LENGTH} characters.`);
    } else if (error) {
      setError(null);
    }
  }

  function attemptSubmit() {
    if (isStreaming) return;
    if (!trimmed) {
      setError("Please enter a question before sending.");
      return;
    }
    if (isTooLong) {
      setError(`Please keep your question under ${MAX_MESSAGE_LENGTH} characters.`);
      return;
    }
    setError(null);
    setVoiceNotice(null);
    onSubmit(trimmed);
  }

  function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    attemptSubmit();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      attemptSubmit();
    }
  }

  function handleVoiceToggle() {
    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }
    const Ctor = getSpeechRecognition();
    if (!Ctor) {
      setVoiceNotice("Voice input is not supported in this browser.");
      return;
    }
    setVoiceNotice(null);
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onstart = () => setIsListening(true);
    rec.onend = () => setIsListening(false);
    rec.onerror = () => {
      setIsListening(false);
      setVoiceNotice("Could not capture speech. Please try again or type your question.");
    };
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim() ?? "";
      if (transcript) {
        handleChange(transcript.slice(0, MAX_MESSAGE_LENGTH));
      }
    };
    recognitionRef.current = rec;
    rec.start();
  }

  const describedByIds = [
    error ? "chat-input-error" : "",
    voiceNotice ? "chat-voice-notice" : "",
    "chat-privacy-notice",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="border-t border-border bg-background/95 px-3 pb-3 pt-2.5 backdrop-blur sm:px-4">
      <div className="mx-auto w-full max-w-3xl">
        <form onSubmit={handleFormSubmit} noValidate className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor="chat-input" className="visually-hidden">
              Ask a question about EKCTC
            </label>
            <Textarea
              ref={textareaRef}
              id="chat-input"
              rows={1}
              value={value}
              onChange={(e) => handleChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask a question..."
              aria-invalid={error ? "true" : undefined}
              aria-describedby={describedByIds}
              className="min-h-11 leading-snug overflow-y-hidden"
            />
          </div>

          <Button
            variant={isListening ? "destructive" : "outline"}
            size="icon"
            onClick={handleVoiceToggle}
            disabled={isStreaming}
            aria-label={isListening ? "Stop voice input" : "Start voice input (en-IN)"}
            aria-pressed={isListening}
            className="h-11 w-11 shrink-0 rounded-full"
          >
            {isListening ? (
              <MicOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Mic className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>

          {isStreaming ? (
            <Button
              variant="destructive"
              size="icon"
              onClick={onStop}
              aria-label="Stop generating"
              className="h-11 w-11 shrink-0 rounded-full"
            >
              <Square className="h-4 w-4 fill-current" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              disabled={!canSend}
              aria-label="Send message"
              className="h-11 w-11 shrink-0 rounded-full"
            >
              <SendHorizontal className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </form>

        <div className="mt-1.5 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            {error && (
              <p id="chat-input-error" role="alert" className="text-xs font-medium text-destructive">
                {error}
              </p>
            )}
            {voiceNotice && (
              <p id="chat-voice-notice" role="status" className="text-xs text-muted-foreground">
                {voiceNotice}
              </p>
            )}
            <p id="chat-privacy-notice" className="text-[11px] leading-snug text-muted-foreground">
              Questions are stored anonymously to improve answers. Please don&apos;t share personal details.
              {" "}
              <span className="font-medium text-foreground/80">
                Unofficial student project. Confirm details with the college office.
              </span>
            </p>
          </div>
          <span
            aria-live="off"
            className={`shrink-0 text-[11px] tabular-nums ${
              isTooLong ? "font-semibold text-destructive" : "text-muted-foreground"
            }`}
          >
            {value.length}/{MAX_MESSAGE_LENGTH}
          </span>
        </div>
      </div>
    </div>
  );
}
