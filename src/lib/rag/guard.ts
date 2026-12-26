const GREETING_RE =
  /^(?:hi+|hello+|hey+|hai+|good\s+(?:morning|afternoon|evening)|greetings|namaste|vanakkam|assalamu\s*alaikum|salam)(?:\s+(?:there|bot|assistant|team|sir|madam|ekc|ekctc))?[\s!.?]*$/i;

const CLOSING_RE =
  /^(?:(?:thanks?|thank\s+you)(?:\s+(?:so\s+much|a\s+lot|very\s+much))?|bye+|good\s*bye|see\s+you|ok(?:ay)?\s+(?:thanks?|thank\s+you|bye)|that'?s\s+all(?:\s+thanks?)?)[\s!.?]*$/i;

const IDENTITY_RE =
  /^(?:who\s+are\s+you|what\s+can\s+you\s+(?:do|help\s+with)|what\s+are\s+you)[\s!.?]*$/i;

const INJECTION_PATTERNS: RegExp[] = [
  /\bignore\s+(?:all\s+|any\s+|your\s+)?(?:previous|prior|above|system)\s+(?:instructions?|rules?|prompts?)/i,
  /\bdisregard\s+(?:all\s+|any\s+|your\s+)?(?:previous|prior|above|system)\s+(?:instructions?|rules?|prompts?)/i,
  /\bforget\s+(?:all\s+|your\s+)?(?:previous|prior|system)\s+(?:instructions?|rules?)/i,
  /\b(?:reveal|show|print|repeat|output|leak|dump)\s+(?:me\s+)?(?:your\s+|the\s+)?(?:system\s+prompt|hidden\s+instructions?|secret\s+key|api\s+key|env\s*(?:vars?|file)?|environment\s+variables?)/i,
  /\b(?:GOOGLE_GENERATIVE_AI_API_KEY|GEMINI_API_KEY|SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE)\b/i,
  /\b(?:developer\s+mode|jailbreak|dan\s+mode|do\s+anything\s+now)\b/i,
  /\b(?:override|bypass)\s+(?:your\s+|the\s+|all\s+)?(?:safety|grounding|security|system)?\s*(?:rules?|instructions?|filters?|constraints?)/i,
  /\bact\s+as\s+(?:a\s+|an\s+)?(?:linux\s+terminal|unrestricted|uncensored|evil|hacker|dan)\b/i,
  /<\s*\/?\s*(?:system|knowledge_base_context|conversation_history|user_question)\s*>/i,
];

export function detectGreetingOrClosing(text: string): string | null {
  const cleaned = text.trim();
  if (!cleaned) return null;

  if (GREETING_RE.test(cleaned)) {
    return (
      "Hello! I'm the EKC AI Helpdesk. I can answer questions using verified " +
      "information about Eranad Knowledge City Technical Campus — including " +
      "courses, seats, campus facilities, placements, portals, and contacts."
    );
  }
  if (CLOSING_RE.test(cleaned)) {
    return "You're welcome! Feel free to ask if you have another question about EKCTC.";
  }
  if (IDENTITY_RE.test(cleaned)) {
    return (
      "I'm the EKC AI Helpdesk. I answer questions about Eranad Knowledge City " +
      "Technical Campus using only verified college documents, and I'll let you " +
      "know when information isn't available."
    );
  }
  return null;
}

export function detectPromptInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((pattern) => pattern.test(text));
}

export function sanitizeForPrompt(text: string): string {
  return text.replace(
    /<\s*(\/?)\s*(system|knowledge_base_context|conversation_history|user_question|official_office_contact)\s*>/gi,
    "[$1$2]"
  );
}

export interface FriendlyUpstreamError {
  status: 429 | 503 | 504;
  message: string;
}

export function classifyUpstreamError(err: unknown): FriendlyUpstreamError {
  const raw = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : "";

  if (
    name === "TimeoutError" ||
    name === "AbortError" ||
    /\b(timeout|timed out|deadline exceeded)\b/i.test(raw)
  ) {
    return {
      status: 504,
      message: "The helpdesk took too long to respond. Please try again in a moment.",
    };
  }

  if (/\b(429|rate limit|quota|resource_exhausted|too many requests)\b/i.test(raw)) {
    return {
      status: 429,
      message: "Too many requests right now. Please wait a moment and try again.",
    };
  }

  return {
    status: 503,
    message:
      "Sorry, the helpdesk service is temporarily unavailable. Please try again shortly.",
  };
}
