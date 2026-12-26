import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ingestKnowledgeDirectory,
  type EmbeddedChunk,
  type KnowledgeStore,
  type StoredDocumentRecord,
} from "@/lib/rag/ingest";
import type { ParsedKnowledgeDocument } from "@/lib/rag/chunker";

class InMemoryKnowledgeStore implements KnowledgeStore {
  docs = new Map<string, StoredDocumentRecord>();
  chunks = new Map<string, EmbeddedChunk[]>();
  private counter = 0;

  async listDocuments(): Promise<StoredDocumentRecord[]> {
    return [...this.docs.values()];
  }

  async upsertDocumentWithChunks(
    doc: ParsedKnowledgeDocument,
    contentHash: string,
    _model: string,
    _dims: number,
    chunks: EmbeddedChunk[]
  ): Promise<void> {
    const existing = this.docs.get(doc.slug);
    const id = existing?.id ?? `doc-${++this.counter}`;
    this.docs.set(doc.slug, { id, slug: doc.slug, contentHash });
    this.chunks.set(doc.slug, [...chunks]);
  }

  async deleteDocumentsBySlugs(slugs: string[]): Promise<void> {
    for (const slug of slugs) {
      this.docs.delete(slug);
      this.chunks.delete(slug);
    }
  }

  totalChunkCount(): number {
    let total = 0;
    for (const list of this.chunks.values()) total += list.length;
    return total;
  }
}

const docMarkdown = (title: string, verified: boolean, body: string) => `---
title: "${title}"
source_file: "source.pdf"
source_date: "2026-12-26"
verified: ${verified}
---

# ${title}

${body}
`;

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ekc-ingest-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await fs.rm(dir, { recursive: true, force: true });
  }
});

describe("ingestKnowledgeDirectory", () => {
  it("ingests only verified: true files, skips unchanged on re-run with zero duplicates, updates changed, and removes deleted/unverified files", async () => {
    const dir = await makeTempDir();
    await fs.writeFile(
      path.join(dir, "about.md"),
      docMarkdown("About", true, "EKCTC is in Manjeri.")
    );
    await fs.writeFile(
      path.join(dir, "hostel.md"),
      docMarkdown("Hostel", true, "Separate boys and girls hostels.")
    );
    await fs.writeFile(
      path.join(dir, "fees.md"),
      docMarkdown("Fees", false, "")
    );

    const store = new InMemoryKnowledgeStore();
    const embedChunk = vi.fn(async () => [0.1, 0.2, 0.3]);

    // First run
    const first = await ingestKnowledgeDirectory({
      directory: dir,
      embeddingModel: "gemini-embedding-001",
      embeddingDimensions: 3,
      store,
      embedChunk,
    });

    expect(first.ingested).toEqual(["about", "hostel"]);
    expect(first.ignoredUnverified).toEqual(["fees"]);
    expect(first.skippedUnchanged).toEqual([]);
    expect(first.removedDeleted).toEqual([]);
    expect(store.docs.size).toBe(2);
    expect(store.totalChunkCount()).toBe(2);
    const callsAfterFirst = embedChunk.mock.calls.length;

    // Second run without changes: skips everything, zero new embeddings, zero duplicates.
    const second = await ingestKnowledgeDirectory({
      directory: dir,
      embeddingModel: "gemini-embedding-001",
      embeddingDimensions: 3,
      store,
      embedChunk,
    });

    expect(second.ingested).toEqual([]);
    expect(second.skippedUnchanged).toEqual(["about", "hostel"]);
    expect(second.ignoredUnverified).toEqual(["fees"]);
    expect(second.chunksWritten).toBe(0);
    expect(embedChunk).toHaveBeenCalledTimes(callsAfterFirst);
    expect(store.docs.size).toBe(2);
    expect(store.totalChunkCount()).toBe(2);

    // Edit about.md, delete hostel.md -> about re-ingested, hostel removed.
    await fs.writeFile(
      path.join(dir, "about.md"),
      docMarkdown("About", true, "EKCTC is located at Cherukulam, Manjeri.")
    );
    await fs.unlink(path.join(dir, "hostel.md"));

    const third = await ingestKnowledgeDirectory({
      directory: dir,
      embeddingModel: "gemini-embedding-001",
      embeddingDimensions: 3,
      store,
      embedChunk,
    });

    expect(third.ingested).toEqual(["about"]);
    expect(third.removedDeleted).toEqual(["hostel"]);
    expect(store.docs.has("about")).toBe(true);
    expect(store.docs.has("hostel")).toBe(false);
    expect(store.totalChunkCount()).toBe(1);

    // Flip about.md to verified: false -> removed from store.
    await fs.writeFile(
      path.join(dir, "about.md"),
      docMarkdown("About", false, "EKCTC is located at Cherukulam, Manjeri.")
    );

    const fourth = await ingestKnowledgeDirectory({
      directory: dir,
      embeddingModel: "gemini-embedding-001",
      embeddingDimensions: 3,
      store,
      embedChunk,
    });

    expect(fourth.removedDeleted).toEqual(["about"]);
    expect(fourth.ignoredUnverified).toEqual(["about", "fees"]);
    expect(store.docs.size).toBe(0);
    expect(store.totalChunkCount()).toBe(0);
  });

  it("throws if a verified: true file has no chunkable body facts", async () => {
    const dir = await makeTempDir();
    await fs.writeFile(path.join(dir, "empty.md"), docMarkdown("Empty", true, ""));

    const store = new InMemoryKnowledgeStore();
    await expect(
      ingestKnowledgeDirectory({
        directory: dir,
        embeddingModel: "gemini-embedding-001",
        embeddingDimensions: 3,
        store,
        embedChunk: async () => [0, 0, 1],
      })
    ).rejects.toThrow(/0 chunks/i);
  });
});
