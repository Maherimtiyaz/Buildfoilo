import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { env } from "@/lib/env";
import { log } from "@/lib/logger";

export class AiError extends Error {
  constructor(
    public code: "not_configured" | "refusal" | "truncated" | "invalid_output" | "rate_limited" | "api_error" | "timeout",
    message: string,
    public retryable = false,
  ) {
    super(message);
  }
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  const key = env().ANTHROPIC_API_KEY;
  if (!key) throw new AiError("not_configured", "ANTHROPIC_API_KEY is not configured");
  // The SDK retries 408/409/429/5xx and connection errors with backoff.
  client ??= new Anthropic({ apiKey: key, maxRetries: 3, timeout: 5 * 60 * 1000 });
  return client;
}

/** Test seam: inject a fake client. */
export function __setClaudeClientForTests(fake: Anthropic | null) {
  client = fake;
}

export type ModelTier = "draft" | "quality";

/** Draft tier (default) for bulk work; quality tier for explicit "regenerate" requests. */
export function aiModel(tier: ModelTier = "draft"): string {
  return tier === "quality" ? env().ANTHROPIC_MODEL : env().ANTHROPIC_DRAFT_MODEL;
}

export type AiUsage = { model: string; inputTokens: number; outputTokens: number; cacheReadTokens: number };

/**
 * Per-instance concurrency cap on Claude calls. Inngest enforces the global
 * cap across instances; this protects deployments that run jobs inline and
 * smooths bursts within one instance.
 */
let active = 0;
const waiting: (() => void)[] = [];
async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  const limit = env().AI_INSTANCE_CONCURRENCY;
  if (active >= limit) await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

type StructuredRequest<S extends z.ZodType> = {
  system: string;
  user: string;
  schema: S;
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
  tier?: ModelTier;
  /** Called with token usage after each successful API response (for spend tracking). */
  onUsage?: (usage: AiUsage) => void;
};

/**
 * One structured-output call. Output is constrained by the JSON schema derived
 * from the Zod schema, then parsed and validated by the SDK. Invalid output is
 * retried once; refusals and truncation surface as typed AiErrors.
 *
 * Server-side refusal fallback is enabled (`fallbacks: "default"`), so a policy
 * decline on the primary model is retried on a fallback model within the call.
 */
export async function generateStructured<S extends z.ZodType>(req: StructuredRequest<S>): Promise<z.infer<S>> {
  return withSlot(() => generateStructuredInner(req));
}

async function generateStructuredInner<S extends z.ZodType>(req: StructuredRequest<S>): Promise<z.infer<S>> {
  const anthropic = getClient();
  const model = aiModel(req.tier);
  let lastError: AiError | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await anthropic.beta.messages.parse({
        model,
        max_tokens: req.maxTokens ?? 16_000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: req.user }],
        output_config: { format: betaZodOutputFormat(req.schema), effort: req.effort ?? "medium" },
      });

      if (response.usage) {
        const usage: AiUsage = {
          model: response.model ?? model,
          inputTokens: (response.usage.input_tokens ?? 0) + (response.usage.cache_creation_input_tokens ?? 0) + (response.usage.cache_read_input_tokens ?? 0),
          outputTokens: response.usage.output_tokens ?? 0,
          cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
        };
        log.info("ai.usage", usage);
        req.onUsage?.(usage);
      }
      if (response.stop_reason === "refusal") {
        throw new AiError("refusal", "The model declined to analyse this repository.");
      }
      if (response.stop_reason === "max_tokens") {
        lastError = new AiError("truncated", "The model output was cut off before it finished.", true);
        continue;
      }
      const parsed = response.parsed_output;
      if (parsed === null || parsed === undefined) {
        lastError = new AiError("invalid_output", "The model returned output that did not match the schema.", true);
        continue;
      }
      return parsed as z.infer<S>;
    } catch (err) {
      if (err instanceof AiError) throw err;
      if (err instanceof Anthropic.RateLimitError) {
        throw new AiError("rate_limited", "Claude API rate limit reached. Try again shortly.", true);
      }
      if (err instanceof Anthropic.APIConnectionTimeoutError) {
        throw new AiError("timeout", "The Claude API timed out.", true);
      }
      if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
        throw new AiError("api_error", "The Claude API key was rejected. Check ANTHROPIC_API_KEY.");
      }
      if (err instanceof Anthropic.BadRequestError) {
        throw new AiError("api_error", "The Claude API rejected the request.");
      }
      if (err instanceof Anthropic.APIError) {
        throw new AiError("api_error", `Claude API error${err.status ? ` (${err.status})` : ""}.`, true);
      }
      // JSON parse / validation errors thrown by the SDK's parser
      lastError = new AiError("invalid_output", "The model returned output that could not be parsed.", true);
    }
  }
  throw lastError ?? new AiError("invalid_output", "The model did not return valid output.");
}
