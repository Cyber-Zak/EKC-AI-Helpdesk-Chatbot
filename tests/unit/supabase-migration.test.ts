import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseKnowledgeMarkdown } from "@/lib/rag/chunker";

describe("Supabase migration security invariants", () => {
  const migrationPath = path.resolve(
    process.cwd(),
    "supabase/migrations/20261226000001_knowledge_base.sql"
  );
  const sql = fs.readFileSync(migrationPath, "utf8").toLowerCase();

  it("enables and forces RLS on every table", () => {
    for (const table of ["knowledge_documents", "knowledge_chunks"]) {
      expect(sql).toContain(
        `alter table public.${table} enable row level security;`
      );
      expect(sql).toContain(
        `alter table public.${table} force row level security;`
      );
    }
  });

  it("revokes all privileges from public, anon, and authenticated on tables, sequences, and functions", () => {
    expect(sql).toContain(
      "revoke all privileges on table public.knowledge_documents from public, anon, authenticated;"
    );
    expect(sql).toContain(
      "revoke all privileges on table public.knowledge_chunks from public, anon, authenticated;"
    );
    expect(sql).toContain(
      "revoke all privileges on all sequences in schema public from public, anon, authenticated;"
    );
    expect(sql).toMatch(
      /revoke execute on function public\.match_knowledge_chunks\([\s\S]*?\)\s*from public, anon, authenticated;/
    );
  });

  it("grants access to service_role and sets default privilege revokes", () => {
    expect(sql).toContain(
      "grant select, insert, update, delete on table public.knowledge_documents to service_role;"
    );
    expect(sql).toContain(
      "grant select, insert, update, delete on table public.knowledge_chunks to service_role;"
    );
    expect(sql).toMatch(
      /grant execute on function public\.match_knowledge_chunks\([\s\S]*?\)\s*to service_role;/
    );
    expect(sql).toContain("alter default privileges in schema public");
  });
});

describe("Phase 5 chat history migration security invariants", () => {
  const migrationPath = path.resolve(
    process.cwd(),
    "supabase/migrations/20261226000002_chat_history.sql"
  );
  const sql = fs.readFileSync(migrationPath, "utf8").toLowerCase();

  it("enables and forces RLS, revokes public/anon/authenticated, and grants service_role on all tables", () => {
    for (const table of ["conversations", "messages", "query_logs"]) {
      expect(sql).toContain(`alter table public.${table} enable row level security;`);
      expect(sql).toContain(`alter table public.${table} force row level security;`);
      expect(sql).toContain(
        `revoke all privileges on table public.${table} from public, anon, authenticated;`
      );
      expect(sql).toContain(
        `grant select, insert, update, delete on table public.${table} to service_role;`
      );
    }
    expect(sql).toContain(
      "revoke all privileges on all sequences in schema public from public, anon, authenticated;"
    );
    expect(sql).toContain(
      "revoke execute on functions from public, anon, authenticated;"
    );
  });
});

describe("eval/retrieval.json integrity", () => {
  it("has at least 40 questions covering typos, casual phrasing, and abbreviations, targeting only verified files", () => {
    const evalPath = path.resolve(process.cwd(), "eval/retrieval.json");
    const cases = JSON.parse(fs.readFileSync(evalPath, "utf8")) as Array<{
      id: string;
      category: string;
      query: string;
      expectedSources: string[];
    }>;

    expect(cases.length).toBeGreaterThanOrEqual(40);
    const categories = new Set(cases.map((c) => c.category));
    expect(categories.has("typo")).toBe(true);
    expect(categories.has("casual")).toBe(true);
    expect(categories.has("abbreviation")).toBe(true);

    const processedDir = path.resolve(process.cwd(), "knowledge/processed");
    const verifiedFiles = new Set<string>();
    for (const file of fs.readdirSync(processedDir)) {
      if (!file.endsWith(".md")) continue;
      const raw = fs.readFileSync(path.join(processedDir, file), "utf8");
      const doc = parseKnowledgeMarkdown(file.slice(0, -3), raw);
      if (doc.frontmatter.verified) {
        verifiedFiles.add(file);
      }
    }

    for (const item of cases) {
      expect(item.expectedSources.length).toBeGreaterThanOrEqual(1);
      for (const source of item.expectedSources) {
        expect(
          verifiedFiles.has(source),
          `Eval case '${item.id}' references non-verified or missing file '${source}'`
        ).toBe(true);
      }
    }
  });
});
