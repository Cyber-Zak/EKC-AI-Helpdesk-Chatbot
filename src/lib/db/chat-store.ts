import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChatMessage, ChatSource, FeedbackValue } from "@/lib/chat-types";
import { createSupabaseAdminClient } from "@/lib/db/supabase-admin";
import { redactQueryPii } from "@/lib/privacy";

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDetail extends ConversationSummary {
  messages: ChatMessage[];
}

export interface ChatHistoryStore {
  listConversations(sessionHash: string): Promise<ConversationSummary[]>;
  getConversation(
    sessionHash: string,
    conversationId: string
  ): Promise<ConversationDetail | null>;
  createConversation(
    sessionHash: string,
    firstUserMessage: string
  ): Promise<ConversationSummary>;
  deleteConversation(sessionHash: string, conversationId: string): Promise<boolean>;
  clearConversations(sessionHash: string): Promise<number>;
  appendMessage(
    sessionHash: string,
    conversationId: string,
    message: {
      id?: string;
      role: "user" | "assistant";
      content: string;
      sources?: ChatSource[];
      isRefusal?: boolean;
    }
  ): Promise<ChatMessage | null>;
  deleteLatestAssistantIfTrailing(
    sessionHash: string,
    conversationId: string
  ): Promise<boolean>;
  setMessageFeedback(
    sessionHash: string,
    messageId: string,
    feedback: FeedbackValue | null
  ): Promise<boolean>;
  logQuery(entry: {
    conversationId: string | null;
    messageId: string | null;
    query: string;
    topVectorScore: number | null;
    isRefusal: boolean;
    latencyMs: number;
  }): Promise<void>;
}

export function makeConversationTitle(prompt: string): string {
  const clean = prompt.trim().replace(/\s+/g, " ");
  if (!clean) return "New conversation";
  return clean.length > 48 ? `${clean.slice(0, 48)}…` : clean;
}

export class SupabaseChatHistoryStore implements ChatHistoryStore {
  private readonly client: SupabaseClient;

  constructor(client?: SupabaseClient) {
    this.client = client ?? createSupabaseAdminClient();
  }

  async listConversations(sessionHash: string): Promise<ConversationSummary[]> {
    const { data, error } = await this.client
      .from("conversations")
      .select("id, title, created_at, updated_at")
      .eq("session_hash", sessionHash)
      .order("updated_at", { ascending: false })
      .limit(100);

    if (error) {
      throw new Error(`Failed to list conversations: ${error.message}`);
    }

    return (data ?? []).map((row) => ({
      id: String(row.id),
      title: String(row.title),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }));
  }

  async getConversation(
    sessionHash: string,
    conversationId: string
  ): Promise<ConversationDetail | null> {
    const { data: conv, error: convError } = await this.client
      .from("conversations")
      .select("id, title, created_at, updated_at")
      .eq("id", conversationId)
      .eq("session_hash", sessionHash)
      .maybeSingle();

    if (convError) {
      throw new Error(`Failed to fetch conversation: ${convError.message}`);
    }
    if (!conv) return null;

    const { data: rows, error: msgError } = await this.client
      .from("messages")
      .select("id, role, content, sources, feedback, created_at")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });

    if (msgError) {
      throw new Error(`Failed to fetch messages: ${msgError.message}`);
    }

    const messages: ChatMessage[] = (rows ?? []).map((row) => ({
      id: String(row.id),
      role: row.role === "user" ? "user" : "assistant",
      content: String(row.content),
      createdAt: String(row.created_at),
      sources: Array.isArray(row.sources) ? (row.sources as ChatSource[]) : [],
      feedback:
        row.feedback === "up" || row.feedback === "down"
          ? row.feedback
          : undefined,
    }));

    return {
      id: String(conv.id),
      title: String(conv.title),
      createdAt: String(conv.created_at),
      updatedAt: String(conv.updated_at),
      messages,
    };
  }

  async createConversation(
    sessionHash: string,
    firstUserMessage: string
  ): Promise<ConversationSummary> {
    const now = new Date().toISOString();
    const { data, error } = await this.client
      .from("conversations")
      .insert({
        session_hash: sessionHash,
        title: makeConversationTitle(firstUserMessage),
        created_at: now,
        updated_at: now,
      })
      .select("id, title, created_at, updated_at")
      .single();

    if (error || !data) {
      throw new Error(
        `Failed to create conversation: ${error?.message ?? "no row returned"}`
      );
    }

    return {
      id: String(data.id),
      title: String(data.title),
      createdAt: String(data.created_at),
      updatedAt: String(data.updated_at),
    };
  }

  async deleteConversation(
    sessionHash: string,
    conversationId: string
  ): Promise<boolean> {
    const owned = await this.verifyOwnership(sessionHash, conversationId);
    if (!owned) return false;

    const { error: logDelError } = await this.client
      .from("query_logs")
      .delete()
      .eq("conversation_id", conversationId);
    if (logDelError) {
      throw new Error(`Failed to delete query logs: ${logDelError.message}`);
    }

    const { data, error } = await this.client
      .from("conversations")
      .delete()
      .eq("id", conversationId)
      .eq("session_hash", sessionHash)
      .select("id");

    if (error) {
      throw new Error(`Failed to delete conversation: ${error.message}`);
    }
    return (data ?? []).length > 0;
  }

  async clearConversations(sessionHash: string): Promise<number> {
    const { data: ownedRows, error: listError } = await this.client
      .from("conversations")
      .select("id")
      .eq("session_hash", sessionHash);

    if (listError) {
      throw new Error(`Failed to list conversations for clear: ${listError.message}`);
    }

    const ids = (ownedRows ?? []).map((row) => String(row.id));
    if (ids.length === 0) return 0;

    const { error: logDelError } = await this.client
      .from("query_logs")
      .delete()
      .in("conversation_id", ids);
    if (logDelError) {
      throw new Error(`Failed to clear query logs: ${logDelError.message}`);
    }

    const { data, error } = await this.client
      .from("conversations")
      .delete()
      .eq("session_hash", sessionHash)
      .select("id");

    if (error) {
      throw new Error(`Failed to clear conversations: ${error.message}`);
    }
    return (data ?? []).length;
  }

  private async verifyOwnership(
    sessionHash: string,
    conversationId: string
  ): Promise<boolean> {
    const { data, error } = await this.client
      .from("conversations")
      .select("id")
      .eq("id", conversationId)
      .eq("session_hash", sessionHash)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to check conversation ownership: ${error.message}`);
    }
    return Boolean(data);
  }

  async appendMessage(
    sessionHash: string,
    conversationId: string,
    message: {
      id?: string;
      role: "user" | "assistant";
      content: string;
      sources?: ChatSource[];
      isRefusal?: boolean;
    }
  ): Promise<ChatMessage | null> {
    const owned = await this.verifyOwnership(sessionHash, conversationId);
    if (!owned) return null;

    const id = message.id ?? crypto.randomUUID();
    const now = new Date().toISOString();

    const { error: msgError } = await this.client.from("messages").insert({
      id,
      conversation_id: conversationId,
      role: message.role,
      content: message.content,
      sources: message.sources ?? [],
      is_refusal: Boolean(message.isRefusal),
      created_at: now,
    });

    if (msgError) {
      throw new Error(`Failed to save message: ${msgError.message}`);
    }

    await this.client
      .from("conversations")
      .update({ updated_at: now })
      .eq("id", conversationId)
      .eq("session_hash", sessionHash);

    return {
      id,
      role: message.role,
      content: message.content,
      createdAt: now,
      sources: message.sources ?? [],
    };
  }

  async deleteLatestAssistantIfTrailing(
    sessionHash: string,
    conversationId: string
  ): Promise<boolean> {
    const owned = await this.verifyOwnership(sessionHash, conversationId);
    if (!owned) return false;

    const { data: last, error: fetchError } = await this.client
      .from("messages")
      .select("id, role")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (fetchError) {
      throw new Error(`Failed to inspect latest message: ${fetchError.message}`);
    }
    if (!last || last.role !== "assistant") return false;

    const { error: delError } = await this.client
      .from("messages")
      .delete()
      .eq("id", String(last.id))
      .eq("conversation_id", conversationId);

    if (delError) {
      throw new Error(`Failed to remove previous answer: ${delError.message}`);
    }
    return true;
  }

  async setMessageFeedback(
    sessionHash: string,
    messageId: string,
    feedback: FeedbackValue | null
  ): Promise<boolean> {
    const { data: msg, error: findError } = await this.client
      .from("messages")
      .select("id, conversation_id, role, conversations!inner(session_hash)")
      .eq("id", messageId)
      .eq("conversations.session_hash", sessionHash)
      .maybeSingle();

    if (findError) {
      throw new Error(`Failed to look up message: ${findError.message}`);
    }
    if (!msg || msg.role !== "assistant") return false;

    const { error: updateError } = await this.client
      .from("messages")
      .update({ feedback })
      .eq("id", messageId)
      .eq("conversation_id", String(msg.conversation_id));

    if (updateError) {
      throw new Error(`Failed to update feedback: ${updateError.message}`);
    }

    await this.client
      .from("query_logs")
      .update({
        helpful: feedback === null ? null : feedback === "up",
      })
      .eq("message_id", messageId);

    return true;
  }

  async logQuery(entry: {
    conversationId: string | null;
    messageId: string | null;
    query: string;
    topVectorScore: number | null;
    isRefusal: boolean;
    latencyMs: number;
  }): Promise<void> {
    const { error } = await this.client.from("query_logs").insert({
      conversation_id: entry.conversationId,
      message_id: entry.messageId,
      query_redacted: redactQueryPii(entry.query),
      top_vector_score: entry.topVectorScore,
      is_refusal: entry.isRefusal,
      latency_ms: Math.max(0, Math.round(entry.latencyMs)),
    });
    if (error) {
      // Never break user chat replies if logging transiently fails.
      console.warn("Query log insert skipped:", error.message);
    }
  }
}
