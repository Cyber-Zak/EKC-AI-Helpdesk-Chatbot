"use client";

import * as React from "react";
import { AlertCircle, Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

let lastAnnouncement = "";

function legacyCopy(text: string): boolean {
  const previousFocus = document.activeElement as HTMLElement | null;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return typeof document.execCommand === "function" && document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

export interface CopyButtonProps {
  text: string;
  label?: string;
}

export function CopyButton({
  text,
  label = "Copy response",
}: CopyButtonProps) {
  const [status, setStatus] = React.useState<"idle" | "copied" | "failed">("idle");
  const [announcement, setAnnouncement] = React.useState("");
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    const content = text.trim();
    if (!content) return;

    if (timerRef.current) clearTimeout(timerRef.current);

    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(content);
        ok = true;
      } else {
        ok = legacyCopy(content);
      }
    } catch {
      ok = legacyCopy(content);
    }

    let message = ok ? "Copied" : "Copy failed";
    if (message === lastAnnouncement) {
      message += "\u00A0";
    }
    lastAnnouncement = message;

    setStatus(ok ? "copied" : "failed");
    setAnnouncement("");
    requestAnimationFrame(() => setAnnouncement(message));

    timerRef.current = setTimeout(() => {
      setStatus("idle");
      setAnnouncement("");
    }, 2000);
  }

  return (
    <span className="relative inline-flex items-center">
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={handleCopy}
        aria-label={label}
        data-copied={status === "copied" ? "" : undefined}
        data-failed={status === "failed" ? "" : undefined}
        className="text-muted-foreground hover:text-foreground"
      >
        {status === "copied" ? (
          <Check className="h-4 w-4 text-ekc-green" aria-hidden="true" />
        ) : status === "failed" ? (
          <AlertCircle className="h-4 w-4 text-destructive" aria-hidden="true" />
        ) : (
          <Copy className="h-4 w-4" aria-hidden="true" />
        )}
      </Button>
      <span
        role="status"
        className={`pointer-events-none ml-1 text-xs transition-opacity ${
          announcement ? "opacity-100" : "opacity-0"
        } ${status === "failed" ? "text-destructive" : "text-muted-foreground"}`}
      >
        {announcement}
      </span>
    </span>
  );
}
