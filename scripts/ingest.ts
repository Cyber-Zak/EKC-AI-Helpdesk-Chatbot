import path from "node:path";
import { loadLocalEnv } from "./load-env";
import { createSupabaseAdminClient } from "@/lib/db/supabase-admin";
import { getEmbeddingConfig } from "@/lib/env";
import { GeminiEmbedder } from "@/lib/rag/embed";
import {
  ingestKnowledgeDirectory,
  SupabaseKnowledgeStore,
} from "@/lib/rag/ingest";

async function main() {
  loadLocalEnv();
  const embedConfig = getEmbeddingConfig();
  const supabase = createSupabaseAdminClient();
  const embedder = new GeminiEmbedder(embedConfig);
  const store = new SupabaseKnowledgeStore(supabase);

  const directory = path.resolve(process.cwd(), "knowledge/processed");
  const summary = await ingestKnowledgeDirectory({
    directory,
    embeddingModel: embedConfig.model,
    embeddingDimensions: embedConfig.dimensions,
    store,
    embedChunk: async (chunk) => {
      const vec = await embedder.embed(
        chunk.content,
        "document",
        chunk.metadata.title
      );
      // Small delay to stay comfortably within free-tier rate limits.
      await new Promise((r) => setTimeout(r, 120));
      return vec;
    },
  });

  console.log("Ingestion complete:");
  console.log(`  Embedding model:      ${embedConfig.model} (${embedConfig.dimensions}d)`);
  console.log(`  Total files scanned:  ${summary.totalFiles}`);
  console.log(`  Ingested/updated:     ${summary.ingested.length} ${summary.ingested.length ? `(${summary.ingested.join(", ")})` : ""}`);
  console.log(`  Skipped (unchanged):  ${summary.skippedUnchanged.length}`);
  console.log(`  Ignored (unverified): ${summary.ignoredUnverified.length} ${summary.ignoredUnverified.length ? `(${summary.ignoredUnverified.join(", ")})` : ""}`);
  console.log(`  Removed (deleted):    ${summary.removedDeleted.length} ${summary.removedDeleted.length ? `(${summary.removedDeleted.join(", ")})` : ""}`);
  console.log(`  Chunks written:       ${summary.chunksWritten}`);
}

main().catch((err) => {
  console.error("Ingestion failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
