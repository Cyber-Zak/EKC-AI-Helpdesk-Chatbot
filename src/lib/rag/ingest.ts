import fs from "node:fs/promises";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  chunkKnowledgeDocument,
  computeContentHash,
  parseKnowledgeMarkdown,
  type KnowledgeChunk,
  type ParsedKnowledgeDocument,
} from "@/lib/rag/chunker";

export interface StoredDocumentRecord {
  id: string;
  slug: string;
  contentHash: string;
}

export interface EmbeddedChunk extends KnowledgeChunk {
  embedding: number[];
}

export interface KnowledgeStore {
  listDocuments(): Promise<StoredDocumentRecord[]>;
  upsertDocumentWithChunks(
    doc: ParsedKnowledgeDocument,
    contentHash: string,
    embeddingModel: string,
    embeddingDimensions: number,
    chunks: EmbeddedChunk[]
  ): Promise<void>;
  deleteDocumentsBySlugs(slugs: string[]): Promise<void>;
}

export interface IngestOptions {
  directory: string;
  embeddingModel: string;
  embeddingDimensions: number;
  store: KnowledgeStore;
  embedChunk: (chunk: KnowledgeChunk) => Promise<number[]>;
  maxChunkChars?: number;
}

export interface IngestSummary {
  totalFiles: number;
  ingested: string[];
  skippedUnchanged: string[];
  ignoredUnverified: string[];
  removedDeleted: string[];
  chunksWritten: number;
}

export async function ingestKnowledgeDirectory(
  options: IngestOptions
): Promise<IngestSummary> {
  const {
    directory,
    embeddingModel,
    embeddingDimensions,
    store,
    embedChunk,
    maxChunkChars,
  } = options;

  const entries = await fs.readdir(directory, { withFileTypes: true });
  const mdFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => entry.name)
    .sort();

  const existingDocs = await store.listDocuments();
  const existingBySlug = new Map(existingDocs.map((d) => [d.slug, d]));
  const activeVerifiedSlugs = new Set<string>();

  const summary: IngestSummary = {
    totalFiles: mdFiles.length,
    ingested: [],
    skippedUnchanged: [],
    ignoredUnverified: [],
    removedDeleted: [],
    chunksWritten: 0,
  };

  for (const filename of mdFiles) {
    const slug = filename.slice(0, -3);
    const fullPath = path.join(directory, filename);
    const rawContent = await fs.readFile(fullPath, "utf8");
    const doc = parseKnowledgeMarkdown(slug, rawContent);

    if (!doc.frontmatter.verified) {
      summary.ignoredUnverified.push(slug);
      continue;
    }

    activeVerifiedSlugs.add(slug);
    const contentHash = computeContentHash(
      doc.rawContent,
      embeddingModel,
      embeddingDimensions
    );

    const existing = existingBySlug.get(slug);
    if (existing && existing.contentHash === contentHash) {
      summary.skippedUnchanged.push(slug);
      continue;
    }

    const chunks = chunkKnowledgeDocument(doc, maxChunkChars);
    if (chunks.length === 0) {
      throw new Error(
        `Verified file '${filename}' produced 0 chunks; add content or set verified: false.`
      );
    }

    const embeddedChunks: EmbeddedChunk[] = [];
    for (const chunk of chunks) {
      const embedding = await embedChunk(chunk);
      embeddedChunks.push({ ...chunk, embedding });
    }

    await store.upsertDocumentWithChunks(
      doc,
      contentHash,
      embeddingModel,
      embeddingDimensions,
      embeddedChunks
    );

    summary.ingested.push(slug);
    summary.chunksWritten += embeddedChunks.length;
  }

  // Delete documents whose files were removed OR flipped back to verified: false.
  const toRemove = existingDocs
    .map((d) => d.slug)
    .filter((slug) => !activeVerifiedSlugs.has(slug))
    .sort();

  if (toRemove.length > 0) {
    await store.deleteDocumentsBySlugs(toRemove);
    summary.removedDeleted.push(...toRemove);
  }

  return summary;
}

export class SupabaseKnowledgeStore implements KnowledgeStore {
  constructor(private readonly client: SupabaseClient) {}

  async listDocuments(): Promise<StoredDocumentRecord[]> {
    const { data, error } = await this.client
      .from("knowledge_documents")
      .select("id, slug, content_hash");
    if (error) {
      throw new Error(`Failed to list knowledge_documents: ${error.message}`);
    }
    return (data ?? []).map((row) => ({
      id: String(row.id),
      slug: String(row.slug),
      contentHash: String(row.content_hash),
    }));
  }

  async upsertDocumentWithChunks(
    doc: ParsedKnowledgeDocument,
    contentHash: string,
    embeddingModel: string,
    embeddingDimensions: number,
    chunks: EmbeddedChunk[]
  ): Promise<void> {
    const { data: upserted, error: docError } = await this.client
      .from("knowledge_documents")
      .upsert(
        {
          slug: doc.slug,
          title: doc.frontmatter.title,
          source_file: doc.frontmatter.sourceFile,
          source_date: doc.frontmatter.sourceDate,
          verified: doc.frontmatter.verified,
          content_hash: contentHash,
          embedding_model: embeddingModel,
          embedding_dimensions: embeddingDimensions,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "slug" }
      )
      .select("id")
      .single();

    if (docError || !upserted) {
      throw new Error(
        `Failed to upsert document '${doc.slug}': ${docError?.message ?? "no row returned"}`
      );
    }

    const documentId = String(upserted.id);

    // Replace chunks for this document atomically-enough for sequential ingest (no stale chunks).
    const { error: deleteError } = await this.client
      .from("knowledge_chunks")
      .delete()
      .eq("document_id", documentId);
    if (deleteError) {
      throw new Error(
        `Failed to clear previous chunks for '${doc.slug}': ${deleteError.message}`
      );
    }

    const rows = chunks.map((chunk) => ({
      document_id: documentId,
      chunk_index: chunk.chunkIndex,
      heading: chunk.heading,
      content: chunk.content,
      metadata: chunk.metadata,
      embedding: chunk.embedding,
    }));

    const { error: insertError } = await this.client
      .from("knowledge_chunks")
      .insert(rows);
    if (insertError) {
      throw new Error(
        `Failed to insert chunks for '${doc.slug}': ${insertError.message}`
      );
    }
  }

  async deleteDocumentsBySlugs(slugs: string[]): Promise<void> {
    if (slugs.length === 0) return;
    const { error } = await this.client
      .from("knowledge_documents")
      .delete()
      .in("slug", slugs);
    if (error) {
      throw new Error(`Failed to delete removed documents: ${error.message}`);
    }
  }
}
