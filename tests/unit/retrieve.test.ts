import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { retrieveKnowledge } from "@/lib/rag/retrieve";

describe("retrieveKnowledge", () => {
  it("returns empty array for blank query without calling embed or RPC", async () => {
    const embedQuery = vi.fn();
    const rpc = vi.fn();
    const res = await retrieveKnowledge("   ", {
      embedQuery,
      supabase: { rpc } as unknown as SupabaseClient,
    });
    expect(res).toEqual([]);
    expect(embedQuery).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("calls match_knowledge_chunks RPC and maps scores and sources", async () => {
    const embedQuery = vi.fn(async () => [0.25, 0.75]);
    const rpc = vi.fn(async () => ({
      data: [
        {
          chunk_id: "c1",
          document_id: "d1",
          document_slug: "about-ekctc",
          document_title: "About EKCTC",
          source_file: "report.pdf",
          source_date: "2026-12-26",
          heading: "About",
          content: "Cherukulam, Manjeri",
          metadata: { has_list: true },
          vector_score: 0.91,
          fts_score: 0.42,
          rrf_score: 0.039,
        },
      ],
      error: null,
    }));

    const res = await retrieveKnowledge("where is ekc", {
      topK: 5,
      embedQuery,
      supabase: { rpc } as unknown as SupabaseClient,
    });

    expect(rpc).toHaveBeenCalledWith("match_knowledge_chunks", {
      query_text: "where is ekc",
      query_embedding: [0.25, 0.75],
      match_count: 5,
      full_text_weight: 1.0,
      semantic_weight: 1.0,
      rrf_k: 50,
      only_verified: true,
    });

    expect(res).toEqual([
      {
        chunkId: "c1",
        documentId: "d1",
        documentSlug: "about-ekctc",
        documentTitle: "About EKCTC",
        sourceFile: "report.pdf",
        sourceDate: "2026-12-26",
        heading: "About",
        content: "Cherukulam, Manjeri",
        metadata: { has_list: true },
        vectorScore: 0.91,
        ftsScore: 0.42,
        rrfScore: 0.039,
      },
    ]);
  });
});
