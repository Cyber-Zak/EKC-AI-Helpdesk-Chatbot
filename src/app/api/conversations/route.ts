import { SupabaseChatHistoryStore } from "@/lib/db/chat-store";
import { attachSessionCookie, resolveSession } from "@/lib/session";

export async function GET(request: Request) {
  const session = resolveSession(request);
  try {
    const store = new SupabaseChatHistoryStore();
    const conversations = await store.listConversations(session.sessionHash);
    return attachSessionCookie(
      Response.json({ conversations }),
      session,
      request
    );
  } catch {
    return attachSessionCookie(
      Response.json(
        { error: "Could not load chat history right now." },
        { status: 503 }
      ),
      session,
      request
    );
  }
}

export async function DELETE(request: Request) {
  const session = resolveSession(request);
  try {
    const store = new SupabaseChatHistoryStore();
    const deleted = await store.clearConversations(session.sessionHash);
    return attachSessionCookie(
      Response.json({ deleted }),
      session,
      request
    );
  } catch {
    return attachSessionCookie(
      Response.json(
        { error: "Could not clear chat history right now." },
        { status: 503 }
      ),
      session,
      request
    );
  }
}
