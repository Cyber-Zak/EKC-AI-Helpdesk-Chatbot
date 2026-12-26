import crypto from "node:crypto";

export const SESSION_COOKIE_NAME = "ekc_session_id";
export const SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 180; // 180 days

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface SessionInfo {
  token: string;
  sessionHash: string;
  isNew: boolean;
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(`ekc-v3:${token}`, "utf8").digest("hex");
}

export function isValidSessionToken(value: string | undefined | null): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

function readCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eqIdx + 1).trim());
    }
  }
  return null;
}

export function resolveSession(request: Request): SessionInfo {
  const existing = readCookieValue(
    request.headers.get("cookie"),
    SESSION_COOKIE_NAME
  );
  if (isValidSessionToken(existing)) {
    return {
      token: existing,
      sessionHash: hashSessionToken(existing),
      isNew: false,
    };
  }
  const token = crypto.randomUUID();
  return {
    token,
    sessionHash: hashSessionToken(token),
    isNew: true,
  };
}

function shouldSetSecureCookie(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto");
  if (proto) {
    return proto.split(",")[0]?.trim() === "https";
  }
  try {
    const url = new URL(request.url);
    if (url.protocol === "https:") return true;
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
      return false;
    }
  } catch {
    // Fall back to NODE_ENV check below.
  }
  return process.env.NODE_ENV === "production";
}

export function buildSessionSetCookie(token: string, request: Request): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${SESSION_COOKIE_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (shouldSetSecureCookie(request)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function attachSessionCookie(
  response: Response,
  session: SessionInfo,
  request: Request
): Response {
  if (!session.isNew) return response;
  response.headers.append(
    "Set-Cookie",
    buildSessionSetCookie(session.token, request)
  );
  return response;
}
