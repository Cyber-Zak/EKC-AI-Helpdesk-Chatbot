import crypto from "node:crypto";

export interface KnowledgeFrontmatter {
  title: string;
  sourceFile: string;
  sourceDate: string;
  verified: boolean;
}

export interface ParsedKnowledgeDocument {
  slug: string;
  frontmatter: KnowledgeFrontmatter;
  body: string;
  rawContent: string;
}

export interface KnowledgeChunk {
  chunkIndex: number;
  heading: string;
  content: string;
  metadata: {
    slug: string;
    title: string;
    source_file: string;
    source_date: string;
    heading: string;
    has_table: boolean;
    has_list: boolean;
  };
}

const HEADING_RE = /^(#{1,6})\s+(.+?)\s*$/;
const LIST_ITEM_RE = /^(?:\s*[-*+]|\s*\d+\.)\s+/;

export function parseKnowledgeMarkdown(
  slug: string,
  rawContent: string
): ParsedKnowledgeDocument {
  const lines = rawContent.replace(/\r\n/g, "\n").split("\n");
  if (lines[0]?.trim() !== "---") {
    throw new Error(`${slug}: missing YAML frontmatter opening '---'`);
  }

  let endIdx = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i]?.trim() === "---") {
      endIdx = i;
      break;
    }
  }
  if (endIdx === -1) {
    throw new Error(`${slug}: missing YAML frontmatter closing '---'`);
  }

  const meta = new Map<string, string>();
  for (let i = 1; i < endIdx; i += 1) {
    const line = (lines[i] ?? "").trim();
    if (!line || line.startsWith("#")) continue;
    const colon = line.indexOf(":");
    if (colon === -1) {
      throw new Error(`${slug}: malformed frontmatter line '${line}'`);
    }
    const key = line.slice(0, colon).trim();
    let val = line.slice(colon + 1).trim();
    if (
      val.length >= 2 &&
      ((val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'")))
    ) {
      val = val.slice(1, -1);
    }
    meta.set(key, val);
  }

  const title = meta.get("title") ?? "";
  const sourceFile = meta.get("source_file") ?? "";
  const sourceDate = meta.get("source_date") ?? "";
  const verifiedRaw = meta.get("verified") ?? "";

  if (!title) throw new Error(`${slug}: missing required frontmatter 'title'`);
  if (!sourceFile)
    throw new Error(`${slug}: missing required frontmatter 'source_file'`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sourceDate)) {
    throw new Error(`${slug}: invalid ISO frontmatter 'source_date'`);
  }
  if (verifiedRaw !== "true" && verifiedRaw !== "false") {
    throw new Error(
      `${slug}: frontmatter 'verified' must be true or false (got '${verifiedRaw}')`
    );
  }

  const body = lines
    .slice(endIdx + 1)
    .join("\n")
    .trim();

  return {
    slug,
    frontmatter: {
      title,
      sourceFile,
      sourceDate,
      verified: verifiedRaw === "true",
    },
    body,
    rawContent: rawContent.replace(/\r\n/g, "\n"),
  };
}

export function computeContentHash(
  rawContent: string,
  embeddingModel: string,
  embeddingDimensions: number
): string {
  const normalized = rawContent.replace(/\r\n/g, "\n");
  return crypto
    .createHash("sha256")
    .update(`${embeddingModel}:${embeddingDimensions}\n${normalized}`, "utf8")
    .digest("hex");
}

interface AtomicBlock {
  text: string;
  isTable: boolean;
  isList: boolean;
}

/**
 * Group lines inside a single heading section into atomic blocks:
 * tables (`|...|`) and lists (`- `, `* `, `1. ` plus indented continuations) stay whole.
 */
function splitIntoAtomicBlocks(lines: string[]): AtomicBlock[] {
  const blocks: AtomicBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Markdown table block — keep entire contiguous table together.
    if (line.trim().startsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("|")) {
        tableLines.push(lines[i] ?? "");
        i += 1;
      }
      blocks.push({
        text: tableLines.join("\n").trim(),
        isTable: true,
        isList: false,
      });
      continue;
    }

    // Markdown list block — keep contiguous list items and nested sub-items together.
    if (LIST_ITEM_RE.test(line)) {
      const listLines: string[] = [];
      while (i < lines.length) {
        const current = lines[i] ?? "";
        if (LIST_ITEM_RE.test(current)) {
          listLines.push(current);
          i += 1;
          continue;
        }
        if (current.trim().length > 0 && /^\s+/.test(current)) {
          listLines.push(current);
          i += 1;
          continue;
        }
        // Keep single blank line between list items if the next non-blank line continues the list.
        if (current.trim().length === 0) {
          const next = lines[i + 1] ?? "";
          if (LIST_ITEM_RE.test(next) || (next.trim().length > 0 && /^\s+/.test(next))) {
            listLines.push(current);
            i += 1;
            continue;
          }
        }
        break;
      }
      blocks.push({
        text: listLines.join("\n").trim(),
        isTable: false,
        isList: true,
      });
      continue;
    }

    // Regular paragraph block.
    const paraLines: string[] = [];
    while (i < lines.length) {
      const current = lines[i] ?? "";
      if (
        !current.trim() ||
        current.trim().startsWith("|") ||
        LIST_ITEM_RE.test(current)
      ) {
        break;
      }
      paraLines.push(current);
      i += 1;
    }
    blocks.push({
      text: paraLines.join("\n").trim(),
      isTable: false,
      isList: false,
    });
  }

  return blocks;
}

/**
 * Chunk a parsed Markdown document by heading while keeping tables and lists whole.
 */
export function chunkKnowledgeDocument(
  doc: ParsedKnowledgeDocument,
  maxChunkChars = 1200
): KnowledgeChunk[] {
  const lines = doc.body.split("\n");
  const sections: Array<{ headingPath: string; lines: string[] }> = [];
  const headingStack: Array<{ level: number; text: string }> = [];
  let currentLines: string[] = [];

  const flushSection = () => {
    if (currentLines.some((l) => l.trim().length > 0)) {
      const headingPath =
        headingStack.length > 0
          ? headingStack.map((h) => h.text).join(" > ")
          : doc.frontmatter.title;
      sections.push({ headingPath, lines: currentLines });
    }
    currentLines = [];
  };

  for (const line of lines) {
    const match = HEADING_RE.exec(line);
    if (match) {
      flushSection();
      const level = (match[1] ?? "#").length;
      const text = (match[2] ?? "").trim();
      while (
        headingStack.length > 0 &&
        (headingStack.at(-1)?.level ?? 0) >= level
      ) {
        headingStack.pop();
      }
      headingStack.push({ level, text });
    } else {
      currentLines.push(line);
    }
  }
  flushSection();

  const chunks: KnowledgeChunk[] = [];

  for (const section of sections) {
    const blocks = splitIntoAtomicBlocks(section.lines);
    if (blocks.length === 0) continue;

    let group: AtomicBlock[] = [];
    let groupLen = 0;

    const flushGroup = () => {
      if (group.length === 0) return;
      const bodyText = group.map((b) => b.text).join("\n\n");
      const content = `${section.headingPath}\n\n${bodyText}`;
      chunks.push({
        chunkIndex: chunks.length,
        heading: section.headingPath,
        content,
        metadata: {
          slug: doc.slug,
          title: doc.frontmatter.title,
          source_file: doc.frontmatter.sourceFile,
          source_date: doc.frontmatter.sourceDate,
          heading: section.headingPath,
          has_table: group.some((b) => b.isTable),
          has_list: group.some((b) => b.isList),
        },
      });
      group = [];
      groupLen = 0;
    };

    for (const block of blocks) {
      const addedLen = block.text.length + (group.length > 0 ? 2 : 0);
      if (group.length > 0 && groupLen + addedLen > maxChunkChars) {
        flushGroup();
      }
      // Never split an individual table or list block even if it exceeds maxChunkChars.
      group.push(block);
      groupLen += addedLen;
    }
    flushGroup();
  }

  return chunks;
}
