import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/chat/route";
import { MAX_MESSAGE_LENGTH } from "@/lib/chat-types";

describe("POST /api/chat route validation and fast-paths", () => {
  it("rejects empty messages with 400", async () => {
    const req = new Request("http://localhost/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.1",
      },
      body: JSON.stringify({ messages: [{ role: "user", content: "   " }] }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("rejects oversized messages with 400", async () => {
    const req = new Request("http://localhost/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.2",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "x".repeat(MAX_MESSAGE_LENGTH + 1) }],
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("answers greetings without hitting external APIs", async () => {
    const req = new Request("http://localhost/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.3",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "hello" }],
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("X-EKC-Fast-Path")).toBe("greeting");
    expect(await res.text()).toContain("EKC AI Helpdesk");
  });
});
