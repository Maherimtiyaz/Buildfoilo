import { authed, ok } from "@/lib/http";
import { getCurrentSession, listSessions, revokeOtherSessions } from "@/lib/auth/session";

/** Describe a user agent without storing or exposing more than needed. */
function describe(ua: string | null): string {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Unknown OS";
  return `${browser} on ${os}`;
}

export const GET = authed(async (_req, { user }) => {
  const current = await getCurrentSession();
  const sessions = await listSessions(user.id);
  return ok({
    sessions: sessions
      .map((s) => ({ id: s.id, device: describe(s.userAgent), createdAt: s.createdAt, lastSeenAt: s.lastSeenAt, current: s.id === current?.sessionId }))
      .sort((a, b) => Number(b.current) - Number(a.current) || b.lastSeenAt.getTime() - a.lastSeenAt.getTime()),
  });
});

/** Sign out all other sessions. */
export const DELETE = authed(async (_req, { user }) => {
  const current = await getCurrentSession();
  return ok({ revoked: await revokeOtherSessions(user.id, current?.sessionId) });
});
