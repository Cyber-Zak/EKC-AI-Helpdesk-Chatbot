import { z } from "zod";
import { SupabaseChatHistoryStore } from "@/lib/db/chat-store";
import { attachSessionCookie, resolveSession } from "@/lib/session";

const uuidSchema = z.string().uuid();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = resolveSession(request);
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return attachSessionCookie(
      Response.json({ error: "Invalid conversation ID." }, { status: 400 }),
      session,
      request
    );
  }

  try {
    const store = new SupabaseChatHistoryStore();
    const conversation = await store.getConversation(session.sessionHash, id);
    if (!conversation) {
      return attachSessionCookie(
        Response.json({ error: "Conversation not found." }, { status: 404 }),
        session,
        request
      );
    }
    return attachSessionCookie(
      Response.json({ conversation }),
      session,
      request
    );
  } catch {
    return attachSessionCookie(
      Response.json(
        { error: "Could not open this conversation right now." },
        { status: 503 }
      ),
      session,
      request
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = resolveSession(request);
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return attachSessionCookie(
      Response.json({ error: "Invalid conversation ID." }, { status: 400 }),
      session,
      request
    );
  }

  try {
    const store = new SupabaseChatHistoryStore();
    const deleted = await store.deleteConversation(session.sessionHash, id);
    if (!deleted) {
      return attachSessionCookie(
        Response.json({ error: "Conversation not found." }, { status: 404 }),
        session,
        request
      );
    }
    return attachSessionCookie(
      Response.json({ deleted: true }),
      session,
      request
    );
  } catch {
    return attachSessionCookie(
      Response.json(
        { error: "Could not delete this conversation right now." },
        { status: 503 }
      ),
      session,
      request
    );
  }
}
