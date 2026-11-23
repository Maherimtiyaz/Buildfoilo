import { NextResponse, type NextRequest } from "next/server";
import { features, env } from "@/lib/env";
import { authorizeUrl, OAUTH_COOKIE } from "@/lib/github/oauth";
import { randomToken } from "@/lib/security/crypto";
import { safeRedirectPath } from "@/lib/validation/url";
import { rateLimit } from "@/lib/security/rate-limit";
import { clientIp } from "@/lib/http";


/** Starts the GitHub OAuth flow. `?private=1` opts in to private repositories. */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  if (!features.github()) {
    return NextResponse.redirect(new URL("/dashboard/settings?github=not_configured", env().APP_URL));
  }
  if (!(await rateLimit(`oauth:${clientIp(req)}`, 30, 15 * 60 * 1000)).allowed) {
    return NextResponse.redirect(new URL("/login?error=rate_limited", env().APP_URL));
  }
  const includePrivate = url.searchParams.get("private") === "1";
  const next = safeRedirectPath(url.searchParams.get("next"), "/dashboard");
  const state = randomToken(24);

  const res = NextResponse.redirect(authorizeUrl(state, includePrivate));
  res.cookies.set(OAUTH_COOKIE, Buffer.from(JSON.stringify({ state, next })).toString("base64url"), {
    httpOnly: true,
    secure: env().NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/github",
    maxAge: 10 * 60,
  });
  return res;
}
