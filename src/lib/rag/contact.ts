import fs from "node:fs/promises";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/db/supabase-admin";
import { parseKnowledgeMarkdown } from "@/lib/rag/chunker";

const CONTACT_SLUG = "contact-and-location";
const CACHE_TTL_MS = 5 * 60_000;

let cachedContact: { value: string; expiresAt: number } | null = null;

function extractCompactContact(markdownOrContent: string): string {
  const lines = markdownOrContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));

  const phones: string[] = [];
  const emails: string[] = [];
  const urls: string[] = [];

  for (const line of lines) {
    const phoneMatches = line.match(/\+91\s?\d{4}\s?\d{2}\s?\d{2}\s?\d{2}/g);
    if (phoneMatches) phones.push(...phoneMatches);

    const emailMatches = line.match(/[A-Za-z0-9._%+-]+@ekc\.edu\.in/gi);
    if (emailMatches) emails.push(...emailMatches);

    const urlMatch = line.match(/https:\/\/ekctc\.edu\.in\/contact-us\/?/i);
    if (urlMatch) urls.push(urlMatch[0]);
  }

  const parts: string[] = [];
  if (phones.length > 0) parts.push(`Phone: ${[...new Set(phones)].join(", ")}`);
  if (emails.length > 0) parts.push(`Email: ${[...new Set(emails)].join(", ")}`);
  if (urls.length > 0) parts.push(`Website: ${[...new Set(urls)].join(", ")}`);

  return parts.join(" | ");
}

/**
 * Loads official EKCTC office contact details strictly from the verified KB
 * (Supabase `contact-and-location` document, falling back to the verified local file).
 */
export async function getOfficialOfficeContact(
  supabase?: SupabaseClient
): Promise<string> {
  if (cachedContact && Date.now() < cachedContact.expiresAt) {
    return cachedContact.value;
  }

  // 1. Try Supabase verified contact document.
  try {
    const client = supabase ?? createSupabaseAdminClient();
    const { data, error } = await client
      .from("knowledge_chunks")
      .select("content, knowledge_documents!inner(slug, verified)")
      .eq("knowledge_documents.slug", CONTACT_SLUG)
      .eq("knowledge_documents.verified", true)
      .order("chunk_index", { ascending: true });

    if (!error && data && data.length > 0) {
      const combined = data.map((row) => String(row.content)).join("\n");
      const compact = extractCompactContact(combined);
      if (compact) {
        cachedContact = { value: compact, expiresAt: Date.now() + CACHE_TTL_MS };
        return compact;
      }
    }
  } catch {
    // Fall through to verified local file.
  }

  // 2. Fallback to verified local markdown file in knowledge/processed/.
  try {
    const filePath = path.resolve(
      process.cwd(),
      `knowledge/processed/${CONTACT_SLUG}.md`
    );
    const raw = await fs.readFile(filePath, "utf8");
    const doc = parseKnowledgeMarkdown(CONTACT_SLUG, raw);
    if (doc.frontmatter.verified) {
      const compact = extractCompactContact(doc.body);
      if (compact) {
        cachedContact = { value: compact, expiresAt: Date.now() + CACHE_TTL_MS };
        return compact;
      }
    }
  } catch {
    // Keep neutral generic fallback without inventing any contact details.
  }

  return "Please contact the EKCTC college office directly.";
}

export function clearOfficeContactCache(): void {
  cachedContact = null;
}
