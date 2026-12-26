import { createClient } from "@supabase/supabase-js";
import { loadLocalEnv } from "./load-env";
import { getEmbeddingConfig, getSupabasePublishableConfig } from "@/lib/env";

interface ProbeResult {
  name: string;
  denied: boolean;
  detail: string;
}

async function main() {
  loadLocalEnv();
  const { url, publishableKey } = getSupabasePublishableConfig();
  const dimensions = getEmbeddingConfig().dimensions;

  const client = createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const dummyVector = new Array<number>(dimensions).fill(0);
  const probes: ProbeResult[] = [];

  const check = async (
    name: string,
    fn: () => PromiseLike<{ error: { message: string; code?: string } | null; data?: unknown }>
  ) => {
    const res = await fn();
    if (res.error) {
      probes.push({
        name,
        denied: true,
        detail: `${res.error.code ?? "ERR"}: ${res.error.message}`,
      });
    } else {
      probes.push({
        name,
        denied: false,
        detail: `UNEXPECTED SUCCESS (data returned: ${JSON.stringify(res.data)})`,
      });
    }
  };

  // Phase 3 knowledge base probes
  await check("SELECT knowledge_documents", () =>
    client.from("knowledge_documents").select("id").limit(1)
  );
  await check("INSERT knowledge_documents", () =>
    client.from("knowledge_documents").insert({
      slug: "rls-probe-should-fail",
      title: "RLS Probe",
      source_file: "probe",
      source_date: "2026-12-26",
      verified: false,
      content_hash: "probe",
      embedding_model: "probe",
      embedding_dimensions: dimensions,
    })
  );
  await check("UPDATE knowledge_documents", () =>
    client.from("knowledge_documents").update({ title: "mutated" }).eq("slug", "about-ekctc")
  );
  await check("DELETE knowledge_documents", () =>
    client.from("knowledge_documents").delete().eq("slug", "about-ekctc")
  );
  await check("SELECT knowledge_chunks", () =>
    client.from("knowledge_chunks").select("id").limit(1)
  );
  await check("INSERT knowledge_chunks", () =>
    client.from("knowledge_chunks").insert({
      document_id: "00000000-0000-0000-0000-000000000000",
      chunk_index: 0,
      heading: "probe",
      content: "probe",
      embedding: dummyVector,
    })
  );
  await check("UPDATE knowledge_chunks", () =>
    client.from("knowledge_chunks").update({ content: "mutated" }).eq("chunk_index", 0)
  );
  await check("DELETE knowledge_chunks", () =>
    client.from("knowledge_chunks").delete().eq("chunk_index", 0)
  );
  await check("RPC match_knowledge_chunks", () =>
    client.rpc("match_knowledge_chunks", {
      query_text: "ekctc",
      query_embedding: dummyVector,
      match_count: 1,
    })
  );

  // Phase 5 chat history & logs probes (full SELECT, INSERT, UPDATE, DELETE on every table)
  await check("SELECT conversations", () =>
    client.from("conversations").select("id").limit(1)
  );
  await check("INSERT conversations", () =>
    client.from("conversations").insert({
      session_hash: "probe",
      title: "probe",
    })
  );
  await check("UPDATE conversations", () =>
    client.from("conversations").update({ title: "mutated" }).eq("session_hash", "probe")
  );
  await check("DELETE conversations", () =>
    client.from("conversations").delete().eq("session_hash", "probe")
  );
  await check("SELECT messages", () =>
    client.from("messages").select("id").limit(1)
  );
  await check("INSERT messages", () =>
    client.from("messages").insert({
      conversation_id: "00000000-0000-0000-0000-000000000000",
      role: "user",
      content: "probe",
    })
  );
  await check("UPDATE messages", () =>
    client.from("messages").update({ content: "mutated" }).eq("role", "user")
  );
  await check("DELETE messages", () =>
    client.from("messages").delete().eq("role", "user")
  );
  await check("SELECT query_logs", () =>
    client.from("query_logs").select("id").limit(1)
  );
  await check("INSERT query_logs", () =>
    client.from("query_logs").insert({
      query_redacted: "probe",
    })
  );
  await check("UPDATE query_logs", () =>
    client.from("query_logs").update({ query_redacted: "mutated" }).eq("query_redacted", "probe")
  );
  await check("DELETE query_logs", () =>
    client.from("query_logs").delete().eq("query_redacted", "probe")
  );

  let failures = 0;
  for (const probe of probes) {
    const label = probe.denied ? "DENIED (OK)" : "ALLOWED (FAIL)";
    console.log(`[${label}] ${probe.name} — ${probe.detail}`);
    if (!probe.denied) failures += 1;
  }

  if (failures > 0) {
    console.error(`RLS verification FAILED: ${failures} probe(s) were not denied.`);
    process.exit(1);
  }
  console.log(`RLS verification PASSED: all ${probes.length} publishable-key probes were denied.`);
}

main().catch((err) => {
  console.error("RLS verification error:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
