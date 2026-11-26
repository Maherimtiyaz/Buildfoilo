import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { rateLimit } from "@/lib/security/rate-limit";
import { env } from "@/lib/env";
import { reportError } from "@/lib/observability";
import type { User } from "@/lib/db/schema";

/** An error that is safe to show to the client. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const notFound = (what = "Resource") => new ApiError(404, "not_found", `${what} not found`);

export type ApiSuccess<T> = { data: T };
export type ApiFailure = { error: { code: string; message: string; issues?: unknown } };

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json<ApiSuccess<T>>({ data }, init);
}

export function failure(status: number, code: string, message: string, issues?: unknown) {
  return NextResponse.json<ApiFailure>({ error: { code, message, ...(issues ? { issues } : {}) } }, { status });
}

export function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

/**
 * CSRF defence for cookie-authenticated mutations: the browser always sends
 * Origin on cross-origin POST/PATCH/DELETE, so require it to match our host.
 * (Session cookies are also SameSite=Lax.)
 */
function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") !== "cross-site";
  try {
    const o = new URL(origin);
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    return o.host === host || o.origin === new URL(env().APP_URL).origin;
  } catch {
    return false;
  }
}

export async function parseJson<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError(400, "invalid_json", "Request body must be valid JSON");
  }
  return schema.parse(body);
}

type Ctx<P> = { params: Promise<P> };
type Options = { rateLimit?: { limit: number; windowMs: number; key?: string } };

type AuthedHandler<P> = (req: NextRequest, ctx: { params: P; user: User }) => Promise<Response>;
type PublicHandler<P> = (req: NextRequest, ctx: { params: P }) => Promise<Response>;

function handleError(err: unknown, req?: NextRequest): Response {
  if (err instanceof ApiError) return failure(err.status, err.code, err.message, err.details);
  if (err instanceof ZodError) {
    return failure(400, "validation_error", "Some fields are invalid", err.issues.map((i) => ({ path: i.path, message: i.message })));
  }
  // Never leak internals; log server-side only, correlated by request id.
  const requestId = req?.headers.get("x-request-id") ?? undefined;
  reportError(err, { event: "api.unhandled_error", path: req ? new URL(req.url).pathname : undefined, method: req?.method, requestId });
  return failure(500, "internal_error", requestId ? `Something went wrong. Please try again. (ref ${requestId.slice(0, 8)})` : "Something went wrong. Please try again.");
}

/** Wraps an authenticated route handler with auth, CSRF, rate limiting and error mapping. */
export function authed<P = Record<string, never>>(handler: AuthedHandler<P>, options: Options = {}) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    try {
      if (req.method !== "GET" && req.method !== "HEAD" && !sameOrigin(req)) {
        return failure(403, "forbidden", "Cross-origin request rejected");
      }
      const user = await getCurrentUser();
      if (!user) return failure(401, "unauthorized", "Please sign in to continue");
      if (options.rateLimit) {
        const rl = await rateLimit(`${options.rateLimit.key ?? new URL(req.url).pathname}:${user.id}`, options.rateLimit.limit, options.rateLimit.windowMs);
        if (!rl.allowed) {
          return failure(429, "rate_limited", "Too many requests. Please wait a moment and try again.");
        }
      }
      const params = await ctx.params;
      // Every `[id]` segment in this API is a UUID; reject others before they reach Postgres.
      const id = (params as Record<string, unknown> | undefined)?.id;
      if (typeof id === "string" && !UUID.test(id)) return failure(404, "not_found", "Not found");
      return await handler(req, { params, user });
    } catch (err) {
      return handleError(err, req);
    }
  };
}

/** Wraps a public route handler with rate limiting (by IP) and error mapping. */
export function publicRoute<P = Record<string, never>>(handler: PublicHandler<P>, options: Options & { csrf?: boolean } = {}) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    try {
      if (options.csrf && req.method !== "GET" && !sameOrigin(req)) {
        return failure(403, "forbidden", "Cross-origin request rejected");
      }
      if (options.rateLimit) {
        const rl = await rateLimit(`${options.rateLimit.key ?? new URL(req.url).pathname}:${clientIp(req)}`, options.rateLimit.limit, options.rateLimit.windowMs);
        if (!rl.allowed) return failure(429, "rate_limited", "Too many requests. Please wait a moment and try again.");
      }
      return await handler(req, { params: await ctx.params });
    } catch (err) {
      return handleError(err, req);
    }
  };
}
