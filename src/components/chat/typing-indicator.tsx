"use client";

export function TypingIndicator() {
  return (
    <div
      role="status"
      aria-label="EKC Helpdesk is typing"
      className="inline-flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-border bg-bot-bubble px-4 py-3 text-bot-bubble-foreground shadow-xs"
    >
      <span className="typing-dot h-2 w-2 rounded-full bg-ekc-blue dark:bg-sky-400" aria-hidden="true" />
      <span className="typing-dot h-2 w-2 rounded-full bg-ekc-gold" aria-hidden="true" />
      <span className="typing-dot h-2 w-2 rounded-full bg-ekc-plum" aria-hidden="true" />
      <span className="visually-hidden">EKC Helpdesk is typing…</span>
    </div>
  );
}
