import { SupabaseChatHistoryStore } from "@/lib/db/chat-store";
import {
  createProductionChatDeps,
  handleChatRequest,
} from "@/lib/rag/chat-pipeline";
import { classifyUpstreamError } from "@/lib/rag/guard";
import { attachSessionCookie, resolveSession } from "@/lib/session";

export const maxDuration = 30;

function hasSupabaseAdminEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY
  );
}

export async function POST(request: Request) {
  const session = resolveSession(request);
  try {
    const chatStore = hasSupabaseAdminEnv()
      ? new SupabaseChatHistoryStore()
      : undefined;
    const deps = createProductionChatDeps({
      sessionHash: session.sessionHash,
      chatStore,
    });
    const response = await handleChatRequest(request, deps);
    return attachSessionCookie(response, session, request);
  } catch (err) {
    const friendly = classifyUpstreamError(err);
    return attachSessionCookie(
      Response.json({ error: friendly.message }, { status: friendly.status }),
      session,
      request
    );
  }
}
