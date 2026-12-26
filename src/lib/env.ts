import { z } from "zod";

const embeddingConfigSchema = z.object({
  apiKey: z.string().min(1, "GOOGLE_GENERATIVE_AI_API_KEY is required"),
  model: z.string().min(1).default("gemini-embedding-001"),
  dimensions: z.coerce.number().int().min(128).max(3072).default(768),
});

const chatConfigSchema = z.object({
  apiKey: z.string().min(1, "GOOGLE_GENERATIVE_AI_API_KEY is required"),
  model: z.string().min(1, "GEMINI_CHAT_MODEL is required"),
  minVectorSimilarity: z.coerce.number().min(0).max(1).default(0.62),
  timeoutMs: z.coerce.number().int().min(1000).max(60000).default(20000),
});

const supabaseAdminSchema = z.object({
  url: z.string().url("NEXT_PUBLIC_SUPABASE_URL must be a valid URL"),
  secretKey: z.string().min(1, "SUPABASE_SECRET_KEY is required"),
});

const supabasePublishableSchema = z.object({
  url: z.string().url("NEXT_PUBLIC_SUPABASE_URL must be a valid URL"),
  publishableKey: z
    .string()
    .min(1, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required"),
});

export type EmbeddingConfig = z.infer<typeof embeddingConfigSchema>;
export type ChatConfig = z.infer<typeof chatConfigSchema>;
export type SupabaseAdminConfig = z.infer<typeof supabaseAdminSchema>;
export type SupabasePublishableConfig = z.infer<typeof supabasePublishableSchema>;

export function getEmbeddingConfig(
  env: NodeJS.ProcessEnv = process.env
): EmbeddingConfig {
  const apiKey = env.GOOGLE_GENERATIVE_AI_API_KEY || env.GEMINI_API_KEY || "";
  const parsed = embeddingConfigSchema.safeParse({
    apiKey,
    model: env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001",
    dimensions: env.GEMINI_EMBEDDING_DIMENSIONS || "768",
  });
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => i.message).join("; ");
    throw new Error(`Invalid embedding configuration: ${names}`);
  }
  return parsed.data;
}

export function getChatConfig(
  env: NodeJS.ProcessEnv = process.env
): ChatConfig {
  const apiKey = env.GOOGLE_GENERATIVE_AI_API_KEY || env.GEMINI_API_KEY || "";
  const parsed = chatConfigSchema.safeParse({
    apiKey,
    model: env.GEMINI_CHAT_MODEL || "",
    minVectorSimilarity: env.MIN_VECTOR_SIMILARITY || "0.62",
    timeoutMs: env.CHAT_TIMEOUT_MS || "20000",
  });
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => i.message).join("; ");
    throw new Error(`Invalid chat configuration: ${names}`);
  }
  return parsed.data;
}

export function getSupabaseAdminConfig(
  env: NodeJS.ProcessEnv = process.env
): SupabaseAdminConfig {
  const parsed = supabaseAdminSchema.safeParse({
    url: env.NEXT_PUBLIC_SUPABASE_URL || "",
    secretKey: env.SUPABASE_SECRET_KEY || "",
  });
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => i.message).join("; ");
    throw new Error(`Invalid Supabase admin configuration: ${names}`);
  }
  return parsed.data;
}

export function getSupabasePublishableConfig(
  env: NodeJS.ProcessEnv = process.env
): SupabasePublishableConfig {
  const parsed = supabasePublishableSchema.safeParse({
    url: env.NEXT_PUBLIC_SUPABASE_URL || "",
    publishableKey:
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      "",
  });
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => i.message).join("; ");
    throw new Error(`Invalid Supabase publishable configuration: ${names}`);
  }
  return parsed.data;
}
