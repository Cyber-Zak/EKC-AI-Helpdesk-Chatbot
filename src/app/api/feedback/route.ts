import { z } from "zod";
import { SupabaseChatHistoryStore } from "@/lib/db/chat-store";
import { attachSessionCookie, resolveSession } from "@/lib/session";

const feedbackSchema = z.object({
  messageId: z.string().uuid(),
  helpful: z.boolean().nullable(),
});

export async function POST(request: Request) {
  const session = resolveSession(request);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return attachSessionCookie(
      Response.json({ error: "Invalid JSON body." }, { status: 400 }),
      session,
      request
    );
  }

  const parsed = feedbackSchema.safeParse(body);
  if (!parsed.success) {
    return attachSessionCookie(
      Response.json({ error: "Invalid feedback payload." }, { status: 400 }),
      session,
      request
    );
  }

  try {
    const store = new SupabaseChatHistoryStore();
    const feedback =
      parsed.data.helpful === null
        ? null
        : parsed.data.helpful
          ? "up"
          : "down";
    const updated = await store.setMessageFeedback(
      session.sessionHash,
      parsed.data.messageId,
      feedback
    );
    if (!updated) {
      return attachSessionCookie(
        Response.json({ error: "Message not found." }, { status: 404 }),
        session,
        request
      );
    }
    return attachSessionCookie(
      Response.json({ saved: true }),
      session,
      request
    );
  } catch {
    return attachSessionCookie(
      Response.json(
        { error: "Could not save feedback right now." },
        { status: 503 }
      ),
      session,
      request
    );
  }
}
