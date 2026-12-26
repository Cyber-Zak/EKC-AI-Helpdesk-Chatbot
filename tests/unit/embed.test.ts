import { describe, expect, it } from "vitest";
import { buildEmbeddingRequest, l2Normalize } from "@/lib/rag/embed";

describe("embedding helpers", () => {
  it("L2-normalizes vectors to unit length", () => {
    const normed = l2Normalize([3, 4]);
    expect(normed[0]).toBeCloseTo(0.6, 6);
    expect(normed[1]).toBeCloseTo(0.8, 6);
    const mag = Math.sqrt(normed.reduce((acc, v) => acc + v * v, 0));
    expect(mag).toBeCloseTo(1.0, 6);
  });

  it("builds taskType requests for gemini-embedding-001", () => {
    const docReq = buildEmbeddingRequest(
      "Chunk content",
      "document",
      { model: "gemini-embedding-001", dimensions: 768 },
      "About EKCTC"
    );
    expect(docReq.config).toEqual({
      taskType: "RETRIEVAL_DOCUMENT",
      title: "About EKCTC",
      outputDimensionality: 768,
    });

    const queryReq = buildEmbeddingRequest("where is ekc", "query", {
      model: "gemini-embedding-001",
      dimensions: 768,
    });
    expect(queryReq.config).toEqual({
      taskType: "RETRIEVAL_QUERY",
      outputDimensionality: 768,
    });
  });

  it("uses text-prefix conventions without taskType for gemini-embedding-2", () => {
    const docReq = buildEmbeddingRequest(
      "Chunk content",
      "document",
      { model: "gemini-embedding-2", dimensions: 768 },
      "About EKCTC"
    );
    expect(docReq.contents).toBe("title: About EKCTC | text: Chunk content");
    expect("taskType" in docReq.config).toBe(false);

    const queryReq = buildEmbeddingRequest("where is ekc", "query", {
      model: "gemini-embedding-2",
      dimensions: 768,
    });
    expect(queryReq.contents).toBe("task: question answering | query: where is ekc");
    expect("taskType" in queryReq.config).toBe(false);
  });
});
