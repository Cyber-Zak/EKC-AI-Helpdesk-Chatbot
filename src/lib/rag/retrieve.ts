import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/db/supabase-admin";
import { getEmbeddingConfig } from "@/lib/env";
import { GeminiEmbedder } from "@/lib/rag/embed";

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  documentSlug: string;
  documentTitle: string;
  sourceFile: string;
  sourceDate: string;
  heading: string;
  content: string;
  metadata: Record<string, unknown>;
  vectorScore: number;
  ftsScore: number;
  rrfScore: number;
}

export interface RetrieveOptions {
  topK?: number;
  fullTextWeight?: number;
  semanticWeight?: number;
  rrfK?: number;
  onlyVerified?: boolean;
  supabase?: SupabaseClient;
  embedQuery?: (query: string) => Promise<number[]>;
}

interface RpcRow {
  chunk_id: string;
  document_id: string;
  document_slug: string;
  document_title: string;
  source_file: string;
  source_date: string;
  heading: string;
  content: string;
  metadata: Record<string, unknown> | null;
  vector_score: number;
  fts_score: number;
  rrf_score: number;
}

export async function retrieveKnowledge(
  query: string,
  options: RetrieveOptions = {}
): Promise<RetrievedChunk[]> {
  const cleaned = query.trim();
  if (!cleaned) return [];

  const {
    topK = 5,
    fullTextWeight = 1.0,
    semanticWeight = 1.0,
    rrfK = 50,
    onlyVerified = true,
  } = options;

  const client = options.supabase ?? createSupabaseAdminClient();
  const embedFn =
    options.embedQuery ??
    ((text: string) => {
      const embedder = new GeminiEmbedder(getEmbeddingConfig());
      return embedder.embed(text, "query");
    });

  const queryEmbedding = await embedFn(cleaned);

  const { data, error } = await client.rpc("match_knowledge_chunks", {
    query_text: cleaned,
    query_embedding: queryEmbedding,
    match_count: topK,
    full_text_weight: fullTextWeight,
    semantic_weight: semanticWeight,
    rrf_k: rrfK,
    only_verified: onlyVerified,
  });

  if (error) {
    throw new Error(`Hybrid retrieval RPC failed: ${error.message}`);
  }

  const rows = (data ?? []) as RpcRow[];
  return rows.map((row) => ({
    chunkId: row.chunk_id,
    documentId: row.document_id,
    documentSlug: row.document_slug,
    documentTitle: row.document_title,
    sourceFile: row.source_file,
    sourceDate: row.source_date,
    heading: row.heading,
    content: row.content,
    metadata: row.metadata ?? {},
    vectorScore: Number(row.vector_score),
    ftsScore: Number(row.fts_score),
    rrfScore: Number(row.rrf_score),
  }));
}
