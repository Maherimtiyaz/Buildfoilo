/**
 * Defence in depth: even after file filtering, scrub anything that looks like a
 * credential from text before it is stored or sent to the model.
 */
const RULES: { re: RegExp; replace: string | ((...m: string[]) => string) }[] = [
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, replace: "[REDACTED PRIVATE KEY]" },
  { re: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g, replace: "[REDACTED AWS KEY]" },
  { re: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b/g, replace: "[REDACTED GITHUB TOKEN]" },
  { re: /\bgithub_pat_[A-Za-z0-9_]{40,}\b/g, replace: "[REDACTED GITHUB TOKEN]" },
  { re: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g, replace: "[REDACTED API KEY]" },
  { re: /\bsk-(proj-)?[A-Za-z0-9_-]{20,}\b/g, replace: "[REDACTED API KEY]" },
  { re: /\b(sk|rk)_(live|test)_[A-Za-z0-9]{16,}\b/g, replace: "[REDACTED STRIPE KEY]" },
  { re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g, replace: "[REDACTED SLACK TOKEN]" },
  { re: /\bAIza[0-9A-Za-z_-]{35}\b/g, replace: "[REDACTED GOOGLE KEY]" },
  { re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, replace: "[REDACTED JWT]" },
  {
    re: /\b([a-z]+:\/\/)([^\s:@/]+):([^\s@/]+)@/gi,
    replace: (_m: string, scheme: string) => `${scheme}[REDACTED]@`,
  },
  {
    // key = "value" style assignments for secret-looking names
    re: /((?:api[_-]?key|secret|password|passwd|token|access[_-]?key|private[_-]?key|client[_-]?secret)["']?\s*[:=]\s*)(["'])([^"'\s]{8,})\2/gi,
    replace: (_m: string, prefix: string, quote: string) => `${prefix}${quote}[REDACTED]${quote}`,
  },
];

export function redactSecrets(text: string): string {
  let out = text;
  for (const rule of RULES) {
    out = out.replace(rule.re, rule.replace as (substring: string, ...args: string[]) => string);
  }
  return out;
}

/** Truncate to a character budget on a line boundary. */
export function truncate(text: string, max: number): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false };
  const cut = text.lastIndexOf("\n", max);
  return { text: `${text.slice(0, cut > max * 0.6 ? cut : max)}\n… [truncated]`, truncated: true };
}
