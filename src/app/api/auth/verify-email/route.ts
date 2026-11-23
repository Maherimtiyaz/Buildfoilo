import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { rateLimit } from "@/lib/security/rate-limit";
import { clientIp } from "@/lib/http";
import { verifyEmail } from "@/services/account.service";

/** Target of the link in verification emails. */
export async function GET(req: NextRequest) {
  if (!(await rateLimit(`verify:${clientIp(req)}`, 30, 15 * 60 * 1000)).allowed) {
    return NextResponse.redirect(new URL("/dashboard/settings?verified=rate_limited", env().APP_URL));
  }
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const ok = await verifyEmail(token);
  return NextResponse.redirect(new URL(`/dashboard/settings?verified=${ok ? "1" : "invalid"}`, env().APP_URL));
}
