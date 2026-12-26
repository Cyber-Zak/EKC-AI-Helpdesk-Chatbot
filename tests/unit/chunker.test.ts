import { describe, expect, it } from "vitest";
import {
  chunkKnowledgeDocument,
  computeContentHash,
  parseKnowledgeMarkdown,
} from "@/lib/rag/chunker";

describe("chunker", () => {
  it("parses valid frontmatter with verified: true and false", () => {
    const raw = `---
title: "Sample Title"
source_file: "knowledge/raw/source.pdf"
source_date: "2026-12-26"
verified: true
---

# Sample Title

Hello world.
`;
    const doc = parseKnowledgeMarkdown("sample", raw);
    expect(doc.frontmatter).toEqual({
      title: "Sample Title",
      sourceFile: "knowledge/raw/source.pdf",
      sourceDate: "2026-12-26",
      verified: true,
    });
    expect(doc.body).toContain("Hello world.");
  });

  it("rejects invalid verified values and missing required fields", () => {
    const badVerified = `---
title: "T"
source_file: "s.pdf"
source_date: "2026-12-26"
verified: maybe
---
Body`;
    expect(() => parseKnowledgeMarkdown("bad", badVerified)).toThrow(/verified/i);

    const missingTitle = `---
source_file: "s.pdf"
source_date: "2026-12-26"
verified: true
---
Body`;
    expect(() => parseKnowledgeMarkdown("bad", missingTitle)).toThrow(/title/i);
  });

  it("chunks by heading breadcrumbs and drops heading-only empty documents", () => {
    const emptyRaw = `---
title: "Empty"
source_file: "s.pdf"
source_date: "2026-12-26"
verified: false
---

# Empty
`;
    const emptyDoc = parseKnowledgeMarkdown("empty", emptyRaw);
    expect(chunkKnowledgeDocument(emptyDoc)).toEqual([]);

    const multiHeading = `---
title: "Guide"
source_file: "s.pdf"
source_date: "2026-12-26"
verified: true
---

# Guide

## Section A

Alpha details.

## Section B

Beta details.
`;
    const chunks = chunkKnowledgeDocument(parseKnowledgeMarkdown("guide", multiHeading));
    expect(chunks).toHaveLength(2);
    expect(chunks[0]?.heading).toBe("Guide > Section A");
    expect(chunks[0]?.content).toContain("Alpha details.");
    expect(chunks[1]?.heading).toBe("Guide > Section B");
    expect(chunks[1]?.content).toContain("Beta details.");
  });

  it("keeps Markdown tables whole even when exceeding maxChunkChars", () => {
    const rows = Array.from({ length: 12 }, (_, i) => `| Programme ${i + 1} | 60 |`).join("\n");
    const raw = `---
title: "Seats"
source_file: "s.pdf"
source_date: "2026-12-26"
verified: true
---

# Seats

## Intake Table

Intro paragraph before the table.

| Programme | Seats |
| --- | ---: |
${rows}
| **Total** | **720** |
`;
    const chunks = chunkKnowledgeDocument(parseKnowledgeMarkdown("seats", raw), 80);
    const tableChunk = chunks.find((c) => c.metadata.has_table);
    expect(tableChunk).toBeDefined();
    expect(tableChunk?.content).toContain("| Programme 1 | 60 |");
    expect(tableChunk?.content).toContain("| Programme 12 | 60 |");
    expect(tableChunk?.content).toContain("| **Total** | **720** |");
  });

  it("keeps Markdown lists with nested sub-items whole", () => {
    const raw = `---
title: "Contacts"
source_file: "s.pdf"
source_date: "2026-12-26"
verified: true
---

# Contacts

- **Phones:**
  - +91 9744 50 00 40
  - +91 9446 00 98 24
  - +91 8086 33 11 55
- **Emails:**
  - office@ekc.edu.in
  - gm@ekc.edu.in
`;
    const chunks = chunkKnowledgeDocument(parseKnowledgeMarkdown("contacts", raw), 60);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.metadata.has_list).toBe(true);
    expect(chunks[0]?.content).toContain("+91 9744 50 00 40");
    expect(chunks[0]?.content).toContain("gm@ekc.edu.in");
  });

  it("changes content hash when content, model, or dimensions change", () => {
    const base = computeContentHash("hello", "gemini-embedding-001", 768);
    expect(computeContentHash("hello!", "gemini-embedding-001", 768)).not.toBe(base);
    expect(computeContentHash("hello", "gemini-embedding-2", 768)).not.toBe(base);
    expect(computeContentHash("hello", "gemini-embedding-001", 1536)).not.toBe(base);
  });
});
