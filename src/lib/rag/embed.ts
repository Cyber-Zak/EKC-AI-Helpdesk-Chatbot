import { GoogleGenAI } from "@google/genai";
import type { EmbeddingConfig } from "@/lib/env";

export type EmbedRole = "document" | "query";

export function l2Normalize(values: number[]): number[] {
  let sumSq = 0;
  for (const v of values) sumSq += v * v;
  const norm = Math.sqrt(sumSq);
  if (norm === 0) return values;
  return values.map((v) => v / norm);
}

export function isEmbeddingV2Model(model: string): boolean {
  return model.toLowerCase().includes("gemini-embedding-2");
}

/**
 * Formats input text according to official Gemini embedding conventions:
 * - gemini-embedding-2: task/title prefix in text, no taskType param
 * - gemini-embedding-001: raw text + taskType param
 */
export function buildEmbeddingRequest(
  text: string,
  role: EmbedRole,
  config: Pick<EmbeddingConfig, "model" | "dimensions">,
  title?: string
) {
  if (isEmbeddingV2Model(config.model)) {
    const contents =
      role === "document"
        ? `title: ${title ?? "none"} | text: ${text}`
        : `task: question answering | query: ${text}`;
    return {
      model: config.model,
      contents,
      config: {
        outputDimensionality: config.dimensions,
      },
    };
  }

  return {
    model: config.model,
    contents: text,
    config: {
      taskType: role === "document" ? "RETRIEVAL_DOCUMENT" : "RETRIEVAL_QUERY",
      ...(role === "document" && title ? { title } : {}),
      outputDimensionality: config.dimensions,
    },
  };
}

function isRetryableError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  return /\b(429|500|502|503|504|rate limit|quota|temporarily unavailable)\b/i.test(
    text
  );
}

export class GeminiEmbedder {
  private readonly client: GoogleGenAI;
  private readonly config: EmbeddingConfig;

  constructor(config: EmbeddingConfig) {
    this.config = config;
    this.client = new GoogleGenAI({ apiKey: config.apiKey });
  }

  async embed(
    text: string,
    role: EmbedRole,
    title?: string
  ): Promise<number[]> {
    const request = buildEmbeddingRequest(text, role, this.config, title);
    let lastError: unknown;

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      try {
        const response = await this.client.models.embedContent(request);
        const values = response.embeddings?.[0]?.values;
        if (!values || values.length !== this.config.dimensions) {
          throw new Error(
            `Expected ${this.config.dimensions} embedding dimensions, got ${values?.length ?? 0}`
          );
        }
        // gemini-embedding-001 returns unnormalized vectors below 3072 dims.
        if (
          !isEmbeddingV2Model(this.config.model) &&
          this.config.dimensions < 3072
        ) {
          return l2Normalize(values);
        }
        return values;
      } catch (err) {
        lastError = err;
        if (attempt === 4 || !isRetryableError(err)) {
          throw err;
        }
        const delayMs = 500 * 2 ** (attempt - 1);
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error("Failed to generate embedding");
  }
}
