import { describe, expect, it } from "vitest";
import {
  buildSessionSetCookie,
  hashSessionToken,
  isValidSessionToken,
  resolveSession,
  SESSION_COOKIE_NAME,
} from "@/lib/session";

describe("session cookie helper", () => {
  it("generates a new UUID v4 token and hashes it when no cookie is present", () => {
    const req = new Request("https://ekctc-helpdesk.example/api/chat");
    const session = resolveSession(req);
    expect(session.isNew).toBe(true);
    expect(isValidSessionToken(session.token)).toBe(true);
    expect(session.sessionHash).toHaveLength(64);
    expect(session.sessionHash).not.toBe(session.token);
  });

  it("reuses a valid existing cookie and replaces malformed cookies", () => {
    const token = "11111111-2222-4333-8444-555555555555";
    const validReq = new Request("https://ekctc-helpdesk.example/api/chat", {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
    });
    const reused = resolveSession(validReq);
    expect(reused.isNew).toBe(false);
    expect(reused.token).toBe(token);
    expect(reused.sessionHash).toBe(hashSessionToken(token));

    const badReq = new Request("https://ekctc-helpdesk.example/api/chat", {
      headers: { cookie: `${SESSION_COOKIE_NAME}=not-a-uuid` },
    });
    const replaced = resolveSession(badReq);
    expect(replaced.isNew).toBe(true);
    expect(replaced.token).not.toBe("not-a-uuid");
  });

  it("sets HttpOnly, SameSite=Lax, and Secure on HTTPS requests", () => {
    const token = "11111111-2222-4333-8444-555555555555";
    const httpsReq = new Request("https://ekctc-helpdesk.example/api/chat");
    const cookie = buildSessionSetCookie(token, httpsReq);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Secure");

    const localReq = new Request("http://127.0.0.1:3000/api/chat");
    const localCookie = buildSessionSetCookie(token, localReq);
    expect(localCookie).toContain("HttpOnly");
    expect(localCookie).not.toContain("Secure");
  });
});
