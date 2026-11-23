import "server-only";
import { z } from "zod";

/**
 * Server environment, validated once on first access. Optional integrations
 * (GitHub, Anthropic, Inngest, Supabase storage) degrade to clearly-labelled
 * demo behaviour when they are not configured.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  /** 32-byte key, base64 or hex, for AES-256-GCM token encryption. */
  ENCRYPTION_KEY: z.string().min(32, "ENCRYPTION_KEY must be a 32-byte base64 or hex string"),

  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),

  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default("claude-opus-5-5"),

  INNGEST_EVENT_KEY: z.string().optional(),
  INNGEST_SIGNING_KEY: z.string().optional(),
  INNGEST_DEV: z.string().optional(),

  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_STORAGE_BUCKET: z.string().default("buildfolio"),

  /** Transactional email via Resend (password reset, verification). Logged to the console when unset. */
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("Buildfolio <onboarding@resend.dev>"),

  /** Shared secret Vercel Cron sends to /api/cron/daily (only used without Inngest). */
  CRON_SECRET: z.string().min(16).optional(),

  /** Allow the demo-data path even when GitHub is configured (never in prod by default). */
  ENABLE_DEMO_MODE: z.enum(["true", "false"]).optional(),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(
    Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== "")),
  );
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}

/** Test seam: re-read process.env on next access. */
export function __resetEnvForTests() {
  cached = null;
}

export const features = {
  github: () => Boolean(env().GITHUB_CLIENT_ID && env().GITHUB_CLIENT_SECRET),
  ai: () => Boolean(env().ANTHROPIC_API_KEY),
  inngest: () => Boolean(env().INNGEST_EVENT_KEY || env().INNGEST_DEV),
  email: () => Boolean(env().RESEND_API_KEY),
  supabaseStorage: () => Boolean(env().SUPABASE_URL && env().SUPABASE_SERVICE_ROLE_KEY),
  demoMode: () =>
    env().ENABLE_DEMO_MODE === "true" ||
    (env().ENABLE_DEMO_MODE !== "false" && !features.github()),
};
