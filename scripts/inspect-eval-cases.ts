import fs from "node:fs/promises";
import path from "node:path";
import { loadLocalEnv } from "./load-env";
import {
  createProductionChatDeps,
  handleChatRequest,
} from "@/lib/rag/chat-pipeline";
import { createRateLimiter } from "@/lib/rate-limit";
import type { RetrievedChunk } from "@/lib/rag/retrieve";

interface FollowUpCase {
  id: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  query: string;
}

interface QueryCase {
  id: string;
  query: string;
}

interface EvalSuite {
  followUps: FollowUpCase[];
  unanswerable: QueryCase[];
}

const TARGET_IDS = ["un-18", "un-25", "un-26", "fu-8"];

async function main() {
  loadLocalEnv();
  const baseDeps = createProductionChatDeps();
  const suite = JSON.parse(
    await fs.readFile(path.resolve(process.cwd(), "eval/chat-eval.json"), "utf8")
  ) as EvalSuite;

  const items: Array<{
    id: string;
    messages: Array<{ role: "user" | "assistant"; content: string }>;
  }> = [];

  for (const id of TARGET_IDS) {
    const u = suite.unanswerable.find((x) => x.id === id);
    if (u) {
      items.push({ id, messages: [{ role: "user", content: u.query }] });
      continue;
    }
    const f = suite.followUps.find((x) => x.id === id);
    if (f) {
      items.push({
        id,
        messages: [...f.history, { role: "user", content: f.query }],
      });
    }
  }

  for (const item of items) {
    let lastRetrieved: RetrievedChunk[] = [];
    const deps = {
      ...baseDeps,
      rateLimiter: createRateLimiter(100, 60_000),
      retrieve: async (q: string, topK: number) => {
        const res = await baseDeps.retrieve(q, topK);
        lastRetrieved = res;
        return res;
      },
    };

    const req = new Request("http://localhost/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "debug-runner",
      },
      body: JSON.stringify({ messages: item.messages }),
    });

    const res = await handleChatRequest(req, deps);
    const body = await res.text();
    const sourcesHeader = decodeURIComponent(
      res.headers.get("X-EKC-Sources") ?? "[]"
    );
    const searchQuery = decodeURIComponent(
      res.headers.get("X-EKC-Search-Query") ?? ""
    );

    console.log(`\n==================== ${item.id} ====================`);
    console.log(`QUERY:        ${item.messages.at(-1)?.content}`);
    console.log(`SEARCH_QUERY: ${searchQuery}`);
    console.log(`STATUS:       ${res.status}`);
    console.log(`X-EKC-Refusal:${res.headers.get("X-EKC-Refusal")}`);
    console.log(`FAST_PATH:    ${res.headers.get("X-EKC-Fast-Path") ?? "(none)"}`);
    console.log(`SOURCES_HDR:  ${sourcesHeader}`);
    console.log("RETRIEVED_CHUNKS:");
    for (const c of lastRetrieved) {
      console.log(
        `  - ${c.documentSlug}.md | heading="${c.heading}" | vec=${c.vectorScore.toFixed(4)} fts=${c.ftsScore.toFixed(4)} rrf=${c.rrfScore.toFixed(4)}`
      );
    }
    console.log("FULL_ANSWER:");
    console.log(body);
    await new Promise((r) => setTimeout(r, 1500));
  }
}

main().catch((err) => {
  console.error("Inspect failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
