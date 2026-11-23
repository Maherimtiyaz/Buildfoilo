/**
 * Minimal structured logger: JSON lines in production (easy to query in Vercel
 * or any log drain), readable output in development. Never pass secrets,
 * tokens or raw repository content as fields.
 */
type Level = "debug" | "info" | "warn" | "error";
type Fields = Record<string, unknown>;

const isProd = process.env.NODE_ENV === "production";
const isTest = process.env.NODE_ENV === "test" || process.env.VITEST === "true";

function serializeError(err: unknown) {
  if (err instanceof Error) return { name: err.name, message: err.message, stack: isProd ? undefined : err.stack };
  return { message: String(err) };
}

function emit(level: Level, event: string, fields: Fields = {}) {
  if (isTest && level !== "error") return;
  const normalized = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v instanceof Error ? serializeError(v) : v]));
  if (isProd) {
    const line = JSON.stringify({ level, event, time: new Date().toISOString(), ...normalized });
    (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
  } else {
    const fn = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
    fn(`[${level}] ${event}`, Object.keys(normalized).length ? normalized : "");
  }
}

export const log = {
  debug: (event: string, fields?: Fields) => emit("debug", event, fields),
  info: (event: string, fields?: Fields) => emit("info", event, fields),
  warn: (event: string, fields?: Fields) => emit("warn", event, fields),
  error: (event: string, fields?: Fields) => emit("error", event, fields),
};
