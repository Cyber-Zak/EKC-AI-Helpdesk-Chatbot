import fs from "node:fs/promises";
import path from "node:path";
import { loadLocalEnv } from "./load-env";
import { createSupabaseAdminClient } from "@/lib/db/supabase-admin";
import { getEmbeddingConfig } from "@/lib/env";
import { GeminiEmbedder } from "@/lib/rag/embed";
import { retrieveKnowledge } from "@/lib/rag/retrieve";

interface EvalCase {
  id: string;
  query: string;
  expectedSources: string[];
  category: "direct" | "typo" | "casual" | "abbreviation";
}

const MIN_HIT_RATE_AT_5 = 0.9;

async function main() {
  loadLocalEnv();
  const evalPath = path.resolve(process.cwd(), "eval/retrieval.json");
  const raw = await fs.readFile(evalPath, "utf8");
  const cases = JSON.parse(raw) as EvalCase[];

  const supabase = createSupabaseAdminClient();
  const embedder = new GeminiEmbedder(getEmbeddingConfig());

  let hit1 = 0;
  let hit3 = 0;
  let hit5 = 0;
  const misses: Array<{
    id: string;
    category: string;
    query: string;
    expected: string[];
    got: Array<{ slug: string; rrf: string; vec: string; fts: string }>;
  }> = [];

  for (const item of cases) {
    const results = await retrieveKnowledge(item.query, {
      topK: 5,
      supabase,
      embedQuery: (q) => embedder.embed(q, "query"),
    });

    const expectedSet = new Set(
      item.expectedSources.map((s) => s.replace(/\.md$/, ""))
    );
    const slugs = results.map((r) => r.documentSlug);

    if (slugs.slice(0, 1).some((s) => expectedSet.has(s))) hit1 += 1;
    if (slugs.slice(0, 3).some((s) => expectedSet.has(s))) hit3 += 1;
    if (slugs.slice(0, 5).some((s) => expectedSet.has(s))) {
      hit5 += 1;
    } else {
      misses.push({
        id: item.id,
        category: item.category,
        query: item.query,
        expected: [...expectedSet],
        got: results.map((r) => ({
          slug: r.documentSlug,
          rrf: r.rrfScore.toFixed(4),
          vec: r.vectorScore.toFixed(3),
          fts: r.ftsScore.toFixed(3),
        })),
      });
    }

    await new Promise((r) => setTimeout(r, 80));
  }

  const total = cases.length;
  const rate1 = hit1 / total;
  const rate3 = hit3 / total;
  const rate5 = hit5 / total;

  console.log(`Retrieval Evaluation (${total} queries):`);
  console.log(`  Hit@1: ${hit1}/${total} (${(rate1 * 100).toFixed(1)}%)`);
  console.log(`  Hit@3: ${hit3}/${total} (${(rate3 * 100).toFixed(1)}%)`);
  console.log(`  Hit@5: ${hit5}/${total} (${(rate5 * 100).toFixed(1)}%)`);

  if (misses.length > 0) {
    console.log(`\nMisses (${misses.length}):`);
    for (const m of misses) {
      console.log(`  - [${m.id}] (${m.category}) "${m.query}"`);
      console.log(`      expected: ${m.expected.join(", ")}`);
      console.log(
        `      got:      ${m.got.map((g) => `${g.slug}(rrf=${g.rrf},vec=${g.vec},fts=${g.fts})`).join(", ")}`
      );
    }
  } else {
    console.log("\nMisses: none");
  }

  if (rate5 < MIN_HIT_RATE_AT_5) {
    console.error(
      `FAILED: Hit@5 ${(rate5 * 100).toFixed(1)}% is below required ${(MIN_HIT_RATE_AT_5 * 100).toFixed(0)}%.`
    );
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Retrieval evaluation failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
